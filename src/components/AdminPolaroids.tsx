import { useEffect, useRef, useState, type ChangeEvent, type Dispatch, type DragEvent, type SetStateAction } from 'react';
import { signUpload, uploadToCloudinary } from '../api/uploads';
import { GUEST_LIMITS } from '../guests/shared';
import { useUser } from '../hooks/useUser';
import { newRow, type PolaroidRow } from '../uploads/polaroidRows';
import { UPLOAD_ACCEPT, uploadProblem } from '../uploads/shared';
import { cloudinaryUrl, isCloudinaryId } from '../utils/cloudinary';

const PUBLIC_ID = /^[\w\-./]+$/;

function Thumb({ publicId }: { publicId: string }) {
  const [failed, setFailed] = useState(false);
  const usable = publicId && PUBLIC_ID.test(publicId) && isCloudinaryId(publicId);
  if (!usable || failed) {
    return (
      <span className="admin-polaroid__thumb admin-polaroid__thumb--empty" aria-hidden="true">
        {publicId ? '?' : ''}
      </span>
    );
  }
  return (
    <img
      className="admin-polaroid__thumb"
      src={cloudinaryUrl(publicId, { w: 160, h: 160, c: 'fill' })}
      alt=""
      onError={() => setFailed(true)}
    />
  );
}

interface AdminPolaroidsProps {
  rows: PolaroidRow[];
  setRows: Dispatch<SetStateAction<PolaroidRow[]>>;
  /** Folder for uploads: the guest's slug (or would-be slug for a new guest). */
  folder: string;
}

/**
 * The polaroid list in the guest dialog. Each row takes a typed Cloudinary id or an uploaded
 * photo; "Upload photos" (or dropping files on the section) adds a row per photo, up to the limit.
 */
export function AdminPolaroids({ rows, setRows, folder }: AdminPolaroidsProps) {
  const { user, password } = useUser();
  const [notice, setNotice] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const controllers = useRef(new Map<string, AbortController>());
  const addInput = useRef<HTMLInputElement>(null);
  const rowInputs = useRef(new Map<string, HTMLInputElement>());

  // Closing the dialog cancels uploads still in flight.
  useEffect(() => {
    const inFlight = controllers.current;
    return () => inFlight.forEach((controller) => controller.abort());
  }, []);

  const patch = (id: string, changes: Partial<PolaroidRow>) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...changes } : row)));

  const upload = async (id: string, file: File) => {
    controllers.current.get(id)?.abort();
    const controller = new AbortController();
    controllers.current.set(id, controller);
    patch(id, { upload: { fileName: file.name, progress: 0 }, error: undefined });
    try {
      if (!user || !password) throw new Error('Sign in again to upload photos.');
      const signed = await signUpload({ slug: user.slug, password }, folder);
      if (controller.signal.aborted) return;
      const publicId = await uploadToCloudinary(
        signed,
        file,
        (progress) => patch(id, { upload: { fileName: file.name, progress } }),
        controller.signal,
      );
      patch(id, { publicId, upload: undefined });
    } catch (caught) {
      if (controller.signal.aborted) return;
      patch(id, { upload: undefined, error: caught instanceof Error ? caught.message : 'The upload failed.' });
    } finally {
      if (controllers.current.get(id) === controller) controllers.current.delete(id);
    }
  };

  /** Adds a row per usable file, as many as there's room for. */
  const addFiles = (files: File[]) => {
    const problems: string[] = [];
    const usable = files.filter((file) => {
      const problem = uploadProblem(file);
      if (problem) problems.push(problem);
      return !problem;
    });
    const room = GUEST_LIMITS.polaroids - rows.length;
    const taken = usable.slice(0, Math.max(0, room));
    if (usable.length > taken.length) {
      problems.push(
        `Only ${GUEST_LIMITS.polaroids} polaroids per guest, so ${usable.length - taken.length} photo${usable.length - taken.length === 1 ? ' was' : 's were'} left out.`,
      );
    }
    setNotice(problems);
    const added = taken.map(() => newRow());
    setRows((current) => [...current, ...added]);
    added.forEach((row, i) => void upload(row.id, taken[i]));
  };

  const replaceFile = (id: string, file: File) => {
    const problem = uploadProblem(file);
    if (problem) patch(id, { error: problem });
    else void upload(id, file);
  };

  const remove = (id: string) => {
    controllers.current.get(id)?.abort();
    controllers.current.delete(id);
    setRows((current) => current.filter((row) => row.id !== id));
  };

  const move = (index: number, by: -1 | 1) =>
    setRows((current) => {
      const next = [...current];
      const [row] = next.splice(index, 1);
      next.splice(index + by, 0, row);
      return next;
    });

  const filesFrom = (event: DragEvent) => [...event.dataTransfer.files];
  const onDragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    setDragging(true);
  };
  const onDragLeave = (event: DragEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
  };

  const room = GUEST_LIMITS.polaroids - rows.length;

  return (
    <section
      className={`admin-form__section admin-polaroids${dragging ? ' admin-polaroids--dragging' : ''}`}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDragging(false);
        addFiles(filesFrom(event));
      }}
    >
      <h3 className="admin-form__heading">Polaroids</h3>
      <p className="admin-form__note">
        Upload photos (or drop them here), or type a Cloudinary image id such as{' '}
        <code>wed/guests/debbie_kwan/1</code>. The first is the Home page polaroid; the rest join the
        gallery. JPEG, PNG, WebP or HEIC, up to 10 MB each.
      </p>

      {rows.map((row, index) => {
        const uploading = Boolean(row.upload);
        const label = `Polaroid ${index + 1}`;
        return (
          <div
            key={row.id}
            className="admin-polaroid"
            onDragOver={onDragOver}
            onDrop={(event) => {
              if (!event.dataTransfer.types.includes('Files')) return;
              event.preventDefault();
              event.stopPropagation();
              setDragging(false);
              const [file] = filesFrom(event);
              if (file) replaceFile(row.id, file);
            }}
          >
            <div className="admin-polaroid__media">
              <Thumb key={row.publicId} publicId={row.publicId} />
              {index === 0 && <span className="admin-polaroid__badge">Home</span>}
            </div>
            <div className="admin-polaroid__fields">
              <input
                aria-label={`${label} image id`}
                placeholder="wed/guests/…"
                value={row.publicId}
                maxLength={GUEST_LIMITS.publicId}
                spellCheck={false}
                disabled={uploading}
                onChange={(e) => patch(row.id, { publicId: e.target.value, error: undefined })}
              />
              <input
                aria-label={`${label} date`}
                placeholder="Date, e.g. 1 29 2022"
                value={row.dateText}
                maxLength={GUEST_LIMITS.dateText}
                onChange={(e) => patch(row.id, { dateText: e.target.value })}
              />
              {row.upload && (
                <div className="admin-polaroid__progress">
                  <progress
                    max={1}
                    value={row.upload.progress}
                    aria-label={`Uploading ${row.upload.fileName}`}
                  />
                  <span>
                    {row.upload.progress >= 1
                      ? 'Processing…'
                      : `Uploading ${Math.round(row.upload.progress * 100)}%`}
                  </span>
                </div>
              )}
              {row.error && (
                <p className="admin-polaroid__error" role="alert">
                  {row.error}
                </p>
              )}
            </div>
            <div className="admin-polaroid__actions">
              <input
                ref={(node) => {
                  if (node) rowInputs.current.set(row.id, node);
                  else rowInputs.current.delete(row.id);
                }}
                type="file"
                accept={UPLOAD_ACCEPT}
                hidden
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) replaceFile(row.id, file);
                }}
              />
              <button
                type="button"
                className="admin-link"
                disabled={uploading}
                onClick={() => rowInputs.current.get(row.id)?.click()}
              >
                {row.publicId ? 'Replace photo' : 'Upload photo'}
              </button>
              <span className="admin-polaroid__order">
                <button
                  type="button"
                  className="admin-polaroid__move"
                  aria-label={`Move ${label} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="admin-polaroid__move"
                  aria-label={`Move ${label} down`}
                  disabled={index === rows.length - 1}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </button>
              </span>
              <button type="button" className="admin-link" onClick={() => remove(row.id)}>
                {uploading ? 'Cancel' : 'Remove'}
              </button>
            </div>
          </div>
        );
      })}

      {notice.length > 0 && (
        <ul className="admin-polaroids__notice" role="alert">
          {notice.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}

      {room > 0 ? (
        <div className="admin-polaroids__add">
          <input
            ref={addInput}
            type="file"
            accept={UPLOAD_ACCEPT}
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              if (files.length) addFiles(files);
            }}
          />
          <button type="button" className="admin-link" onClick={() => addInput.current?.click()}>
            + Upload photos
          </button>
          <button type="button" className="admin-link" onClick={() => setRows((current) => [...current, newRow()])}>
            + Add by image id
          </button>
          <span className="admin-check__meta">
            {room} of {GUEST_LIMITS.polaroids} left
          </span>
        </div>
      ) : (
        <p className="admin-form__note">That’s the most polaroids a guest can have.</p>
      )}
    </section>
  );
}
