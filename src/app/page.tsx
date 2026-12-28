import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BadgeCheck, Flag, MapPin, PhoneOff, Plus, ShieldCheck, UsersRound } from "lucide-react";
import { QuizButton } from "@/components/crews/QuizButton";
import { TableOfSix } from "@/components/crews/TableOfSix";
import { splitCrewTime } from "@/components/crews/format";
import { CREW_REFUND_CUTOFF_HOURS, CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";
import { CREW_FORMATS } from "@/lib/crews/quiz";
import { listOpenSlots } from "@/lib/crews/server";
import type { CrewSlotView } from "@/lib/crews/types";
import { getLegalDetails } from "@/lib/legal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/** Notes beside the hero table: the kind of answers a crew is put together on. */
const HERO_LABELS = ["you", "listens first", "talks films", "dry humour", "Hinglish", "plans ahead"] as const;

const FORMAT_IMAGES: Record<string, string> = {
  coffee: "/images/experiences/art-cafe.png",
  comedy: "/images/experiences/comedy-club.png",
  karting: "/images/experiences/karting-arena.png",
  film: "/images/experiences/cinema-lounge.png",
  rooftop: "/images/experiences/rooftop-evening.png",
};

const STEPS = [
  {
    title: "Take the quiz",
    body: "Seven quick questions about how you like to spend a Saturday, plus the areas you can get to. About two minutes.",
  },
  {
    title: "Pick a Saturday",
    body: "Choose a date that suits you, or let us invite you to the next one in your areas.",
  },
  {
    title: "Meet your crew of six",
    body: "You and five others at a café, a show, a track or a film. First names and the place arrive a day before.",
  },
  {
    title: "Meet again as a crew",
    body: "After the Saturday, tell us privately if you\u2019d like a reunion. If most of your crew says yes, we set up another Saturday for the whole group.",
  },
];

const SAFETY = [
  { icon: ShieldCheck, title: "18+ for every crew", body: "And 25+ where drinks are likely." },
  { icon: MapPin, title: "Public places only", body: "Cafés, comedy rooms, karting tracks and cinemas. Never anyone\u2019s home." },
  {
    icon: BadgeCheck,
    title: "Real, reachable people",
    body: "Everyone confirms their email with a one-time code and gives us their WhatsApp number.",
  },
  { icon: UsersRound, title: "Balanced tables", body: "A woman is never the only woman at a table." },
  { icon: Flag, title: "Report anyone, privately", body: "A person reviews every report within 24 hours." },
  { icon: PhoneOff, title: "Your number stays with us", body: "We never share your phone number with your crew." },
];

const FAQ = [
  {
    q: "Is this a dating app?",
    a: "No. Freezme organises group outings for making friends. Every crew is a group of six, we never pair people off, and there are no profiles, photos or private chats.",
  },
  {
    q: "How are crews put together?",
    a: "From your quiz answers \u2014 your energy, interests, language and age group \u2014 using fixed rules. Then a person checks every table before it\u2019s confirmed. There\u2019s no AI involved.",
  },
  {
    q: "Can I bring a friend?",
    a: "Yes. Ask them to take the quiz too, and add their email where it says \u201cComing with a friend?\u201d. We\u2019ll seat you together.",
  },
  {
    q: "What if I can\u2019t make it?",
    a: "Tap \u201cI can\u2019t make it\u201d on your crew page so someone else gets the seat. If someone often doesn\u2019t turn up, we pause their invites.",
  },
  {
    q: "What does it cost?",
    a: `${CREW_SEAT_PRICE_LABEL} a seat, including all taxes. The quiz and the invite list are free. At the venue, you pay for what you order \u2014 your coffee, your show ticket, your laps \u2014 straight to the caf\u00e9, theatre or track.`,
  },
  {
    q: "When do I pay?",
    a: "When you pick a Saturday, you pay for your seat on the last step of signing up, and it\u2019s confirmed as soon as the payment goes through. Joining the list for the next Saturday is free; you pay when you pick one.",
  },
  {
    q: "Can I get a refund?",
    a: `Yes, in full, if we can\u2019t place you in a crew, if we cancel or move the Saturday, or if you cancel at least ${CREW_REFUND_CUTOFF_HOURS} hours before it starts; after that, the seat can\u2019t be refunded. Our team approves each refund, then it goes back to the account you paid from.`,
  },
  {
    q: "Where do crews meet?",
    a: "In Bandra\u2013Khar first, at public cafés, comedy rooms, karting tracks and cinemas. More areas open as more people join.",
  },
];

type HomeSearch = Record<string, string | string[] | undefined>;

export default async function HomePage({ searchParams }: { searchParams: Promise<HomeSearch> }) {
  const search = await searchParams;

  // Old shared links to the evening planner (/?prompt=… or /?q=…) still land on the planner.
  if (search.prompt !== undefined || search.q !== undefined) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(search)) {
      for (const v of [value].flat()) if (v !== undefined) query.append(key, v);
    }
    redirect(`/explore?${query.toString()}`);
  }

  let slots: CrewSlotView[] = [];
  try {
    slots = (await listOpenSlots(4)).slice(0, 4);
  } catch {
    // The database can be unreachable on a cold start; the page still explains the product.
  }
  const next = slots[0];
  const supportEmail = getLegalDetails().supportEmail;

  return (
    <div>
      {/* 1. Hero */}
      <section className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-border-archival pb-3 pt-5 font-mono-data text-[11px] uppercase tracking-[0.18em]">
          <p className="font-semibold text-ink">Mumbai · Saturdays</p>
          <p className="text-ink-muted">
            {next ? (
              <>
                Next crew <span className="text-ink">{splitCrewTime(next.startsAt).day}</span>
              </>
            ) : (
              "First crews · Bandra–Khar"
            )}
          </p>
        </div>

        <div className="grid items-center gap-10 pb-12 pt-10 sm:gap-12 sm:pb-20 sm:pt-14 lg:grid-cols-12 lg:gap-8 lg:pb-28 lg:pt-16">
          <div className="lg:col-span-6">
            <h1 className="crew-rise font-serif-display text-[3.35rem] leading-[0.94] tracking-[-0.01em] text-ink sm:text-7xl lg:text-[6.6rem] lg:leading-[0.9]">
              Meet <em className="italic">five new people</em> this Saturday.
            </h1>
            <p
              className="crew-rise mt-7 max-w-xl text-lg leading-relaxed text-ink-muted sm:text-xl"
              style={{ animationDelay: "120ms" }}
            >
              Take a 2-minute quiz. We put you in a group of six people you&rsquo;ll get along with and plan
              the afternoon &mdash; a café, a show, a game, a film.
            </p>
            <div
              className="crew-rise mt-9 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7"
              style={{ animationDelay: "220ms" }}
            >
              <QuizButton size="lg" className="w-full sm:w-auto" />
              <a
                href="#how-it-works"
                className="self-start text-base font-semibold text-ink underline decoration-border-archival decoration-2 underline-offset-[6px] transition hover:decoration-ink sm:self-auto"
              >
                How it works
              </a>
            </div>
            <ul
              className="crew-rise mt-8 flex flex-col gap-2 text-sm text-ink-muted sm:flex-row sm:flex-wrap sm:gap-x-6 sm:gap-y-2"
              style={{ animationDelay: "300ms" }}
            >
              {[
                `${CREW_SEAT_PRICE_LABEL} a seat \u00b7 the quiz is free`,
                "At the venue, you pay only for what you order",
                "Public places \u00b7 everyone confirms their email",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-muted" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <TableOfSix
              filled={6}
              labels={HERO_LABELS}
              stagger={{ startMs: 450, stepMs: 230 }}
              idle
              className="mx-auto hidden w-full max-w-[620px] sm:block lg:max-w-none lg:translate-x-4"
              title="A round table with six seats. One of them is yours; five other people in your crew fill the others."
            />
            <TableOfSix
              filled={6}
              youLabel
              stagger={{ startMs: 450, stepMs: 230 }}
              idle
              className="mx-auto block w-full max-w-[320px] sm:hidden"
              title="A round table with six seats. One of them is yours; five other people in your crew fill the others."
            />
          </div>
        </div>
      </section>

      {/* 2. How it works */}
      <section id="how-it-works" aria-labelledby="how-heading" className="scroll-mt-16 border-t border-border-archival">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-6 lg:px-8 lg:py-28">
          <h2 id="how-heading" className="font-serif-display text-5xl leading-none text-ink sm:text-6xl">
            How it works
          </h2>
          <ol className="mt-12 grid lg:mt-16 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="grid grid-cols-[3rem_1fr] gap-x-3 border-t border-border-archival py-7 lg:block lg:border-l lg:border-t-0 lg:px-7 lg:py-1 lg:first:border-l-0 lg:first:pl-0"
              >
                <span className="font-serif-display text-5xl italic leading-none text-ink lg:text-6xl" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="lg:mt-6">
                  <h3 className="text-balance font-serif-display text-[1.75rem] leading-tight text-ink">
                    <span className="sr-only">Step {i + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-2 text-pretty text-[15px] leading-relaxed text-ink-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 3. Next Saturdays */}
      <section aria-labelledby="next-heading" className="border-t border-border-archival">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-28">
          <div className="lg:col-span-4">
            <h2 id="next-heading" className="font-serif-display text-5xl leading-none text-ink sm:text-6xl">
              Next Saturdays
            </h2>
            {slots.length > 0 && (
              <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-ink-muted">
                Pick one in the quiz, or ask us to invite you to the next one in your areas.
              </p>
            )}
          </div>

          <div className="lg:col-span-8">
            {slots.length > 0 ? (
              <ul className="border-t border-ink">
                {slots.map((slot) => {
                  const { day, time } = splitCrewTime(slot.startsAt);
                  return (
                    <li key={slot.id}>
                      <Link
                        href={`/join?slot=${encodeURIComponent(slot.id)}`}
                        className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-border-archival py-5 transition-colors hover:bg-sand/70 sm:grid-cols-[9.5rem_1fr_auto] sm:px-3"
                      >
                        <p className="font-mono-data text-xs uppercase tracking-[0.12em] text-ink-muted sm:text-[13px]">
                          <span className="text-ink">{day}</span>
                          <span className="sm:hidden"> · </span>
                          <span className="sr-only hidden sm:inline">, </span>
                          <span className="sm:mt-1 sm:block">{time}</span>
                        </p>
                        <div className="col-start-1 sm:col-start-2">
                          <p className="font-serif-display text-[1.75rem] leading-tight text-ink sm:text-3xl">
                            {slot.formatLabel}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
                            <span>{slot.areaLabel}</span>
                            {slot.minAge > 18 && (
                              <span className="border border-border-archival px-1.5 py-0.5 font-mono-data text-[11px] text-ink">
                                <span className="sr-only">, </span>
                                {slot.minAge}+
                              </span>
                            )}
                            {slot.seatsLeft < 10 && (
                              <span className="font-mono-data text-[12px] font-semibold text-ink">
                                <span className="sr-only">, </span>
                                {slot.seatsLeft} {slot.seatsLeft === 1 ? "seat" : "seats"} left
                              </span>
                            )}
                          </p>
                        </div>
                        <span className="col-start-2 row-span-2 row-start-1 inline-flex items-center gap-2 text-sm font-semibold text-ink sm:col-start-3 sm:row-span-1">
                          <span className="hidden sm:inline">Ask for a seat</span>
                          <ArrowRight
                            className="h-5 w-5 text-ink transition-transform group-hover:translate-x-1"
                            aria-hidden="true"
                          />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="border border-dashed border-ink-muted/40 bg-surface/70 p-7 sm:p-10">
                <p className="font-serif-display text-3xl leading-tight text-ink sm:text-4xl">
                  The first crews meet in Bandra&ndash;Khar.
                </p>
                <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
                  Take the quiz and you&rsquo;ll get the first invites.
                </p>
                <QuizButton className="mt-7" />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4. What a crew does */}
      <section aria-labelledby="formats-heading" className="border-t border-border-archival">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="grid gap-4 lg:grid-cols-12 lg:items-end lg:gap-8">
            <h2 id="formats-heading" className="font-serif-display text-5xl leading-none text-ink sm:text-6xl lg:col-span-6">
              What a crew does
            </h2>
            <p className="max-w-lg text-[15px] leading-relaxed text-ink-muted lg:col-span-6 lg:justify-self-end">
              Crews meet at public cafés, comedy rooms, karting tracks and cinemas. Everyone pays for their own order
              or ticket.
            </p>
          </div>

          <ul className="mt-12 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:mt-16 lg:grid-cols-5">
            {CREW_FORMATS.map((format, i) => (
              <li key={format.id} className={`${i === 0 ? "col-span-2 sm:col-span-1" : ""} ${i % 2 === 1 ? "lg:mt-14" : ""}`}>
                <figure>
                  <div className="border border-border-archival bg-surface p-1.5">
                    <div className={`relative overflow-hidden ${i === 0 ? "aspect-[4/3] sm:aspect-[4/5]" : "aspect-[4/5]"}`}>
                      <Image
                        src={FORMAT_IMAGES[format.id] ?? FORMAT_IMAGES.coffee}
                        alt=""
                        fill
                        sizes={
                          i === 0
                            ? "(min-width: 1024px) 18vw, (min-width: 640px) 31vw, 100vw"
                            : "(min-width: 1024px) 18vw, (min-width: 640px) 31vw, 50vw"
                        }
                        className="object-cover saturate-[0.85] sepia-[0.06]"
                      />
                    </div>
                  </div>
                  <figcaption className="mt-4">
                    <span className="font-mono-data text-[11px] tracking-[0.16em] text-ink-muted">0{i + 1}</span>
                    <p className="mt-1 font-serif-display text-2xl leading-tight text-ink">{format.label}</p>
                    {format.note && <p className="mt-1 text-pretty text-sm leading-snug text-ink-muted">{format.note}</p>}
                  </figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 5. What it costs */}
      <section aria-labelledby="cost-heading" className="border-y border-border-archival bg-sand/70">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-16 sm:px-6 lg:grid-cols-12 lg:items-end lg:gap-8 lg:px-8 lg:py-24">
          <div className="lg:col-span-7">
            <p className="font-mono-data text-xs font-semibold uppercase tracking-[0.18em] text-ink-muted">What it costs</p>
            <h2
              id="cost-heading"
              className="mt-2 font-serif-display text-[5.25rem] leading-[0.86] tracking-[-0.02em] text-ink sm:text-[8.5rem] lg:text-[10.5rem]"
            >
              {CREW_SEAT_PRICE_LABEL}
              <span className="sr-only"> a seat</span>
            </h2>
            <p className="mt-3 font-mono-data text-xs uppercase tracking-[0.16em] text-ink-muted" aria-hidden="true">
              A seat &middot; all taxes included
            </p>
          </div>
          <div className="max-w-md space-y-3 text-lg leading-relaxed lg:col-span-5 lg:pb-6">
            <p className="text-ink">
              It covers organising your Saturday: your crew of six, the reservation, and a person checking every table.
              The quiz and the invite list are free.
            </p>
            <p className="text-ink-muted">
              At the venue, you pay for what you order &mdash; your coffee, your show ticket, your laps. Full refund if we
              can&rsquo;t place you, or if you cancel at least {CREW_REFUND_CUTOFF_HOURS} hours before.
            </p>
            <p>
              <Link
                href="/pricing"
                className="text-base font-semibold text-ink underline decoration-ink-muted underline-offset-4 hover:decoration-ink"
              >
                Pricing and refunds
              </Link>
            </p>
          </div>
        </div>
      </section>

      {/* 6. Safety */}
      <section id="safety" aria-labelledby="safety-heading" className="scroll-mt-16">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-28">
          <div className="lg:col-span-4">
            <h2 id="safety-heading" className="font-serif-display text-5xl leading-none text-ink sm:text-6xl">
              Safety
            </h2>
            <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-ink-muted">
              Small groups, public places, real people. To report someone, write to{" "}
              <a
                href={`mailto:${supportEmail}?subject=${encodeURIComponent("Crew report")}`}
                className="font-semibold text-ink underline decoration-ink-muted underline-offset-4 hover:decoration-ink"
              >
                {supportEmail}
              </a>
              . Only our team sees it.
            </p>
          </div>
          <ul className="grid border-t border-ink sm:grid-cols-2 sm:gap-x-8 lg:col-span-8">
            {SAFETY.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4 border-b border-border-archival py-6">
                <Icon className="mt-1 h-5 w-5 shrink-0 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
                <div>
                  <h3 className="text-base font-semibold text-ink">{title}</h3>
                  <p className="mt-1 text-pretty text-[15px] leading-relaxed text-ink-muted">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 7. FAQ */}
      <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-16 border-t border-border-archival">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-28">
          <h2 id="faq-heading" className="font-serif-display text-5xl leading-none text-ink sm:text-6xl lg:col-span-4">
            Questions
          </h2>
          <div className="border-t border-ink lg:col-span-8">
            {FAQ.map((item) => (
              <details key={item.q} className="group border-b border-border-archival">
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-6 py-4 font-serif-display text-2xl leading-snug text-ink sm:text-[1.7rem] [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <Plus
                    className="h-5 w-5 shrink-0 text-ink-muted transition-transform duration-200 group-open:rotate-45 group-open:text-ink"
                    aria-hidden="true"
                  />
                </summary>
                <p className="max-w-2xl text-pretty pb-6 pr-8 text-base leading-relaxed text-ink-muted">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Closing band */}
      <section aria-labelledby="closing-heading" className="border-t border-border-archival">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-4 pt-20 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-8 lg:pt-28">
          <div className="lg:col-span-8">
            <h2 id="closing-heading" className="font-serif-display text-5xl leading-[0.98] text-ink sm:text-6xl lg:text-7xl">
              Six seats. <em className="italic">One of them is yours.</em>
            </h2>
            <QuizButton size="lg" className="mt-9 w-full sm:w-auto" />
          </div>
          <div className="lg:col-span-4">
            <TableOfSix filled={1} youLabel className="mx-auto w-52 lg:w-64" />
          </div>
        </div>
      </section>
    </div>
  );
}
