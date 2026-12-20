import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ATTIRE_PAPER, type AttireGuide } from '../config/attire';
import { cloudinarySrcSet, cloudinaryUrl } from '../utils/cloudinary';

const paper = { '--paper': `url(${ATTIRE_PAPER})` } as CSSProperties;

interface AttireGuideDialogProps {
  guide: AttireGuide;
  eventName: string;
  onClose: () => void;
}

/** What to wear to one event: paper with painted edges and a small watercolor of example outfits. */
export function AttireGuideDialog({ guide, eventName, onClose }: AttireGuideDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // The words stand on their own if the picture can't load.
  const [imageFailed, setImageFailed] = useState(false);

  // Open as a modal on mount; the parent unmounts this component to close it.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      // Closing before React removes it (so a layout effect) gives focus back to the link.
      dialog?.close();
      root.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="attire-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Clicks on the backdrop land on the <dialog> itself; clicks inside land on its children.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="attire-dialog__card" style={paper}>
        <button type="button" className="attire-dialog__close" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="attire-dialog__body">
          <p className="attire-dialog__event">{eventName}</p>
          <h2 className="attire-dialog__title" id={titleId}>
            {guide.title}
          </h2>
          <p className="attire-dialog__summary">{guide.summary}</p>
          {!imageFailed && (
            <img
              className="attire-dialog__image"
              src={cloudinaryUrl(guide.image, { w: 480, c: 'limit' })}
              srcSet={cloudinarySrcSet(guide.image, [240, 480, 720])}
              sizes="253px"
              alt={guide.alt}
              onError={() => setImageFailed(true)}
            />
          )}
          <dl className="attire-dialog__list">
            <div>
              <dt>Ladies</dt>
              <dd>{guide.ladies}</dd>
            </div>
            <div>
              <dt>Gentlemen</dt>
              <dd>{guide.gentlemen}</dd>
            </div>
          </dl>
        </div>
      </div>
    </dialog>
  );
}
