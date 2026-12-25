import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ArrowDown, Clock, MapPin, MessageCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { platform } from '@/platform';
import { DEMO_SITES, isDemoSiteId } from './demoSites';
import type { DemoSite, DemoSiteId } from './demoSites';

const SERIF_FONT_URL = 'https://fonts.googleapis.com/css2?family=DM+Serif+Display&display=swap';

const VISIT = [
  { icon: Clock, title: 'Timings', text: 'Your opening hours, always up to date.' },
  { icon: MapPin, title: 'Location', text: 'Your address, with a map to reach you.' },
  { icon: MessageCircle, title: 'WhatsApp', text: 'A button that opens a chat with you.' },
];

const DAYS = ['Today', 'Tomorrow', 'This weekend'];

function Choices({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <fieldset className="mt-7">
      <legend className="text-sm opacity-80">{label}</legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={cn(
              'min-h-[44px] rounded-full border px-5 text-[15px] font-semibold transition-colors duration-fast focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffffff]',
              option === value
                ? 'border-[#ffffff] bg-[#ffffff] text-[#1f2430]'
                : 'border-[#ffffff]/40 text-[#ffffff] hover:border-[#ffffff]',
            )}
          >
            {option}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Lets the owner play the customer and see the WhatsApp message they would receive. */
function EnquiryDemo({
  site,
  name,
  heading,
}: {
  site: DemoSite;
  name: string;
  heading: (text: string) => ReactNode;
}) {
  const [offer, setOffer] = useState(site.offers[0]?.title ?? '');
  const [day, setDay] = useState('Tomorrow');

  return (
    <section
      id="enquiry"
      style={{ backgroundColor: site.dark }}
      className="scroll-mt-4 text-[#ffffff]"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 sm:py-24 md:grid-cols-2">
        <div className="min-w-0">
          {heading('Customers reach you on WhatsApp')}
          <p className="mt-4 max-w-md text-base leading-relaxed opacity-85">
            Try it as a customer. Pick something and see the message that would reach your phone.
          </p>
          <Choices
            label="I am interested in"
            options={site.offers.map((o) => o.title)}
            value={offer}
            onChange={setOffer}
          />
          <Choices label="When" options={DAYS} value={day} onChange={setDay} />
        </div>

        <div className="mx-auto w-full min-w-0 max-w-[340px] overflow-hidden rounded-[32px] border-[6px] border-[#0b0d12] bg-[#efe7dd] text-[#1f2430] shadow-2xl">
          <div className="flex items-center gap-3 bg-[#075e54] px-4 py-3 text-[#ffffff]">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ffffff]/20 text-sm font-bold">
              C
            </span>
            <div>
              <p className="text-[15px] font-semibold leading-tight">New customer</p>
              <p className="text-xs opacity-80">Sample chat</p>
            </div>
          </div>
          <div className="flex min-h-[270px] flex-col justify-end p-4">
            <p
              key={`${offer}-${day}`}
              aria-live="polite"
              className="animate-rise-in self-start break-words rounded-2xl rounded-tl-sm bg-[#ffffff] px-4 py-3 text-[15px] leading-relaxed shadow-sm"
            >
              Hello {name}, I saw your website.
              <br />
              Interested in: <strong>{offer}</strong>
              <br />
              When: <strong>{day}</strong>
            </p>
            <p className="mt-4 text-center text-xs text-[#5c554c]">
              Only a preview. Nothing is sent.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Public sample website for one type of business, with only the name filled in. It says
 * clearly that it is a sample, so nobody takes it for the business's real site.
 */
export function DemoSitePage() {
  const { type } = useParams();
  const [params] = useSearchParams();
  const id: DemoSiteId = isDemoSiteId(type) ? type : 'business';
  const site: DemoSite = DEMO_SITES[id];
  const name = params.get('name')?.trim().slice(0, 60) || `Your ${site.label}`;
  const photo = (file: string) => `/samples/${id}-${file}.webp`;

  useEffect(() => {
    platform.dom.setDocumentTitle(`${name} · Sample website`);
  }, [name]);

  const headingFont = site.serif
    ? 'font-["DM_Serif_Display",Georgia,serif] font-normal'
    : 'font-display font-extrabold tracking-tight';
  const heading = (text: string) => (
    <h2 className={cn('text-[32px] leading-[1.1] sm:text-[44px]', headingFont)}>{text}</h2>
  );
  // A long name still has to fit a phone without filling the whole screen.
  const nameSize =
    name.length > 32
      ? 'text-[34px] sm:text-[56px]'
      : name.length > 16
        ? 'text-[44px] sm:text-[76px]'
        : 'text-[60px] sm:text-[108px]';

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-[#ffffff] text-[#1f2430]">
      {site.serif && <link rel="stylesheet" href={SERIF_FONT_URL} />}
      <p className="bg-[#fff4d6] px-4 py-2 text-center text-xs font-medium text-[#6b4e00]">
        Sample design prepared for {name}. This is not their official website.
      </p>

      <header
        style={{ backgroundColor: site.dark }}
        className="relative isolate flex min-h-[min(86svh,820px)] flex-col text-[#ffffff]"
      >
        <picture>
          <source media="(max-width: 640px)" srcSet={photo('hero-phone')} />
          <img
            src={photo('hero')}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 -z-20 h-full w-full object-cover"
          />
        </picture>
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10"
          style={{
            background: `linear-gradient(to top, ${site.dark} 0%, ${site.dark}cc 32%, ${site.dark}1a 68%, ${site.dark}99 100%)`,
          }}
        />
        <nav
          aria-label="Sample site"
          className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-6 px-5 pt-4 text-[15px] font-semibold sm:justify-end sm:px-8"
        >
          {[
            ['#offers', site.offerTitle],
            ['#photos', 'Photos'],
            ['#visit', 'Contact'],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="inline-flex min-h-[44px] items-center underline-offset-4 hover:underline"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="mx-auto mt-auto w-full max-w-6xl px-5 pb-12 pt-24 sm:px-8 sm:pb-16">
          <h1
            className={cn(
              'animate-rise-in break-words leading-[0.98] [text-wrap:balance]',
              nameSize,
              headingFont,
            )}
          >
            {name}
          </h1>
          <p className="mt-5 max-w-xl text-lg font-medium sm:text-xl">{site.headline}</p>
          <a
            href={site.action.startsWith('See') ? '#offers' : '#enquiry'}
            className="mt-7 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#ffffff] px-7 text-base font-bold text-[#1f2430] transition-transform duration-fast hover:-translate-y-0.5"
          >
            {site.action}
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </header>

      <main>
        <section id="offers" className="mx-auto max-w-6xl scroll-mt-4 px-5 py-16 sm:px-8 sm:py-24">
          <div className="gap-10 md:flex md:items-end md:justify-between">
            {heading(site.offerTitle)}
            <p className="mt-4 max-w-sm text-base leading-relaxed text-[#596072] md:mt-0">
              {site.intro}
            </p>
          </div>
          <ul className="mt-10 grid gap-10 sm:grid-cols-3 sm:gap-6">
            {site.offers.map((offer, index) => (
              <li key={offer.title} className="group min-w-0">
                <div className="overflow-hidden rounded-2xl" style={{ backgroundColor: site.dark }}>
                  <img
                    src={photo(String(index + 1))}
                    alt=""
                    width={720}
                    height={540}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover transition-transform duration-slow group-hover:scale-105 sm:aspect-[4/5]"
                  />
                </div>
                <h3 className="mt-4 text-xl font-bold">{offer.title}</h3>
                <p className="mt-1 text-base leading-relaxed text-[#596072]">{offer.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="photos"
          aria-label="Photos"
          className="mx-auto grid max-w-6xl scroll-mt-4 gap-4 px-5 pb-16 sm:grid-cols-[3fr_2fr] sm:gap-6 sm:px-8 sm:pb-24"
        >
          {site.gallery.map((caption, index) => (
            <figure
              key={caption}
              style={{ backgroundColor: site.dark }}
              className="relative h-60 min-w-0 overflow-hidden rounded-2xl sm:h-[420px]"
            >
              <img
                src={photo(String(index + 4))}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <figcaption className="absolute bottom-3 left-3 rounded-full bg-[#ffffff] px-4 py-1.5 text-sm font-semibold">
                {caption}
              </figcaption>
            </figure>
          ))}
        </section>

        <EnquiryDemo key={id} site={site} name={name} heading={heading} />

        <section id="visit" className="mx-auto max-w-6xl scroll-mt-4 px-5 py-16 sm:px-8 sm:py-24">
          {heading('Visit or message us')}
          <ul className="mt-10 grid gap-8 sm:grid-cols-3">
            {VISIT.map(({ icon: Icon, title, text }) => (
              <li key={title}>
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-full"
                  style={{ backgroundColor: site.accent, color: site.dark }}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-xl font-bold">{title}</h3>
                <p className="mt-1 text-base leading-relaxed text-[#596072]">{text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer style={{ backgroundColor: site.accent, color: '#14161c' }}>
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">
          {heading('Like this design?')}
          <p className="mt-4 max-w-xl text-lg leading-relaxed">
            Reply to the WhatsApp message that brought you here. The sample photos and text will be
            replaced with your own photos, timings and services.
          </p>
        </div>
      </footer>
    </div>
  );
}
