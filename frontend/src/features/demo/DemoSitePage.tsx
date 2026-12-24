import { useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Clock, ImageIcon, MapPin, MessageCircle } from 'lucide-react';
import { platform } from '@/platform';
import { DEMO_SITES, isDemoSiteId } from './demoSites';
import type { DemoSite } from './demoSites';

const CONTACT = [
  { icon: Clock, title: 'Timings', text: 'Your opening hours go here.' },
  { icon: MapPin, title: 'Location', text: 'Your address and map go here.' },
  { icon: MessageCircle, title: 'WhatsApp', text: 'Customers message you in one tap.' },
];

/**
 * Public sample website for one type of business, with only the name filled in. It says
 * clearly that it is a sample, so nobody takes it for the business's real site.
 */
export function DemoSitePage() {
  const { type } = useParams();
  const [params] = useSearchParams();
  const site: DemoSite = DEMO_SITES[isDemoSiteId(type) ? type : 'business'];
  const name = params.get('name')?.trim().slice(0, 60) || `Your ${site.label}`;

  useEffect(() => {
    platform.dom.setDocumentTitle(`${name} · Sample website`);
  }, [name]);

  return (
    <div className="min-h-[100dvh] bg-[#ffffff] text-[#1f2430]">
      <p className="bg-[#fff4d6] px-4 py-2 text-center text-xs font-medium text-[#6b4e00]">
        Sample design prepared for {name}. This is not their official website.
      </p>

      <header style={{ backgroundColor: site.dark }} className="text-[#ffffff]">
        <div className="mx-auto max-w-5xl px-5 pb-20 pt-6 sm:pb-28">
          <div className="flex items-center justify-between gap-4">
            <span className="min-w-0 truncate font-display text-lg font-bold">{name}</span>
            <nav aria-label="Sample site" className="flex shrink-0 gap-4 text-sm opacity-90">
              <a href="#offers">{site.offerTitle}</a>
              <a href="#contact" className="hidden sm:inline">
                Contact
              </a>
            </nav>
          </div>
          <h1 className="mt-16 max-w-2xl font-display text-4xl font-extrabold leading-tight sm:mt-24 sm:text-6xl">
            {site.headline}
          </h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed opacity-85 sm:text-lg">
            {site.intro}
          </p>
          <a
            href={site.action.startsWith('See') ? '#offers' : '#contact'}
            style={{ backgroundColor: site.accent, color: site.dark }}
            className="mt-8 inline-flex min-h-[48px] items-center rounded-full px-7 text-base font-bold"
          >
            {site.action}
          </a>
        </div>
      </header>

      <main>
        <section id="offers" className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
          <h2 className="font-display text-2xl font-bold sm:text-3xl">{site.offerTitle}</h2>
          <ul className="mt-7 grid gap-4 sm:grid-cols-3">
            {site.offers.map((offer) => (
              <li
                key={offer.title}
                style={{ borderTopColor: site.accent }}
                className="rounded-xl border border-t-4 border-[#e6e8ee] p-5"
              >
                <h3 className="text-lg font-bold">{offer.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#596072]">{offer.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-[#f5f6f9]">
          <div className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
            <h2 className="font-display text-2xl font-bold sm:text-3xl">Gallery</h2>
            <ul className="mt-7 grid gap-4 sm:grid-cols-3">
              {site.gallery.map((caption, index) => (
                <li
                  key={caption}
                  style={{ backgroundColor: index === 1 ? site.accent : site.dark }}
                  className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl"
                >
                  <ImageIcon
                    className="h-7 w-7"
                    style={{ color: index === 1 ? site.dark : site.accent }}
                    aria-hidden="true"
                  />
                  <span
                    className="text-sm font-semibold"
                    style={{ color: index === 1 ? site.dark : '#ffffff' }}
                  >
                    {caption}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="contact" className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
          <h2 className="font-display text-2xl font-bold sm:text-3xl">Visit or message us</h2>
          <ul className="mt-7 grid gap-6 sm:grid-cols-3">
            {CONTACT.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <Icon
                  className="mt-0.5 h-5 w-5 shrink-0"
                  style={{ color: site.accent }}
                  aria-hidden="true"
                />
                <div>
                  <h3 className="font-bold">{title}</h3>
                  <p className="mt-0.5 text-sm text-[#596072]">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer
        style={{ backgroundColor: site.dark }}
        className="px-5 py-12 text-center text-[#ffffff]"
      >
        <p className="font-display text-xl font-bold">Like this design?</p>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed opacity-85">
          Reply to the WhatsApp message that brought you here. Your photos, timings and services
          will be added for you.
        </p>
      </footer>
    </div>
  );
}
