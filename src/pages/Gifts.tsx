import { FooterBand } from '../components/FooterBand';
import { HomeHeader } from '../components/HomeHeader';
import { GIFTS_PATH, REGISTRY_URL } from '../config/nav';
import { cloudinarySrcSet, cloudinaryUrl } from '../utils/cloudinary';

const FLOWERS_PUBLIC_ID = 'wed/site/flowers';

export default function Gifts() {
  return (
    <main className="home-page home-page--schedule paper-bg gifts">
      {/* Home's green frame, round the whole screen: the masthead and footer bands sit on it. */}
      <div className="letter-home__frame gifts__frame" aria-hidden="true" />
      {/* Home's redwoods, the very same layer, so they stay put going from one page to the other. */}
      <div className="letter-home__bg letter-home__bg--a" aria-hidden="true" />
      <div className="masthead-band">
        <HomeHeader variant="masthead" activePath={GIFTS_PATH} />
      </div>
      <section className="gifts__content" aria-labelledby="gifts-title">
        {/* No visible title: the message carries the page; the heading is for screen readers. */}
        <h1 id="gifts-title" className="visually-hidden">
          Gift
        </h1>
        <img
          className="gifts__flowers"
          src={cloudinaryUrl(FLOWERS_PUBLIC_ID, { w: 240, c: 'limit' })}
          srcSet={cloudinarySrcSet(FLOWERS_PUBLIC_ID, [120, 240, 360])}
          sizes="(max-width: 480px) 90px, 110px"
          width={800}
          height={738}
          alt=""
          aria-hidden="true"
        />
        <p className="gifts__body">
          {/* Each sentence starts on its own line and balances its own wrapping. */}
          <span className="gifts__line">Gifts are welcome, but never required.</span>{' '}
          <span className="gifts__line">For those interested, our registry is below.</span>
        </p>
        <a
          className="gifts__link"
          href={REGISTRY_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          View our registry
          <svg
            className="gifts__link-icon"
            viewBox="0 0 16 16"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M5 11 11 5" />
            <path d="M6 5h5v5" />
          </svg>
          <span className="visually-hidden"> (opens in a new tab)</span>
        </a>
      </section>
      <FooterBand />
    </main>
  );
}
