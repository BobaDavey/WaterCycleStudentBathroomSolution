"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Crown, Droplets, Footprints, Gift, Sparkles, Toilet, Users, X } from "lucide-react";
import { api, post } from "@/lib/client";
import type { StudentWrapped, TeacherWrapped, TeacherWrappedClass, WrappedStatValue, WrappedUnavailable } from "@/lib/contracts";
import { WRAPPED_COPY, wrappedJoke, type WrappedCategory } from "@/lib/wrapped";
import styles from "./wrapped-story.module.css";

type Tone = "forest" | "cream" | "lime" | "peach";
interface Slide { key: string; tone: Tone; label: string; content: ReactNode; }
type WrappedData = StudentWrapped | TeacherWrapped;

/** December-only banner that opens the story; the X hides it for the rest of the year. */
export function WrappedBanner({ role }: { role: "student" | "teacher" }) {
  const [data, setData] = useState<WrappedData | null>(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let active = true;
    api<WrappedData | WrappedUnavailable>(`/${role}/wrapped`).then(result => { if (active && result.available) setData(result); }).catch(() => {});
    return () => { active = false; };
  }, [role]);
  if (!data || hidden) return null;
  const copy = role === "student" ? WRAPPED_COPY.studentBanner : WRAPPED_COPY.teacherBanner;
  async function dismiss() {
    setHidden(true); setOpen(false);
    try { await post("/wrapped/dismiss"); } catch { setHidden(false); }
  }
  return <>
    <section className={styles.banner} aria-label="Your breaks, Wrapped">
      <button type="button" className={styles.bannerOpen} onClick={() => setOpen(true)}>
        <span className={styles.bannerIcon} aria-hidden="true"><Gift size={22} /></span>
        <span className={styles.bannerText}><strong>{copy.title}</strong><span>{copy.detail}</span></span>
        <span className={styles.bannerCta} aria-hidden="true">Open<ChevronRight size={16} /></span>
      </button>
      <button type="button" className={styles.bannerClose} aria-label="Dismiss Your breaks, Wrapped for this year" title="Hide for this year" onClick={() => void dismiss()}><X size={17} /></button>
    </section>
    {open && <WrappedStory slides={"classes" in data ? teacherSlides(data) : studentSlides(data)} onClose={() => setOpen(false)} />}
  </>;
}

const categoryIcon: Record<WrappedCategory, ReactNode> = { restroom: <Toilet size={26} />, water: <Droplets size={26} />, combined: <Footprints size={26} /> };
const categoryLabel: Record<WrappedCategory, string> = { restroom: "RESTROOM", water: "WATER FOUNTAIN", combined: "THE GRAND TOTAL" };
const categoryTone: Record<WrappedCategory, Tone> = { restroom: "cream", water: "lime", combined: "forest" };
const minutes = (value: number) => `${value} min`;

function StatSlide({ category, stat }: { category: WrappedCategory; stat: WrappedStatValue }) {
  const [number, ...rest] = WRAPPED_COPY.headline[category](stat.minutes).split(" ");
  return <div className={styles.slideBody}>
    <span className={styles.slideIcon} aria-hidden="true">{categoryIcon[category]}</span>
    <p className={styles.eyebrow}>{categoryLabel[category]}</p>
    <h2 className={styles.headline}><span className={styles.bigNumber}>{number}</span> {rest.join(" ")}</h2>
    <p className={styles.topPill}>Top {stat.topPercent}%.</p>
    <p className={styles.joke}>{wrappedJoke(category, stat)}</p>
  </div>;
}

export function studentSlides(data: StudentWrapped): Slide[] {
  const intro = WRAPPED_COPY.intro(data.year);
  const categories: WrappedCategory[] = ["restroom", "water", "combined"];
  return [
    { key: "intro", tone: "forest", label: "Intro", content: <div className={`${styles.slideBody} ${styles.introBody}`}>
      <span className={styles.introBadge}><Sparkles size={15} />{data.year} · WATERCYCLE</span>
      <h2 className={styles.introTitle}>{intro.title}</h2>
      {intro.lines.map(line => <p key={line} className={styles.introLine}>{line}</p>)}
      <p className={styles.tapHint} aria-hidden="true">Tap to continue <ChevronRight size={15} /></p>
    </div> },
    ...categories.map(category => ({ key: category, tone: categoryTone[category], label: categoryLabel[category], content: <StatSlide category={category} stat={data[category]} /> })),
    { key: "outro", tone: "peach", label: "Summary", content: <div className={styles.slideBody}>
      <span className={styles.slideIcon} aria-hidden="true"><Gift size={26} /></span>
      <p className={styles.eyebrow}>YOUR {data.year}, WRAPPED</p>
      <ul className={styles.summary}>
        {categories.map(category => <li key={category}><span>{categoryIcon[category]}{category === "combined" ? "Total" : category === "water" ? "Water" : "Restroom"}</span><strong>{minutes(data[category].minutes)}</strong><em>Top {data[category].topPercent}%</em></li>)}
      </ul>
      <p className={styles.outro}>{WRAPPED_COPY.outro(data.year)}</p>
    </div> },
  ];
}

function className(item: TeacherWrappedClass) {
  const period = item.period ? (/^period\b/i.test(item.period) ? item.period : `Period ${item.period}`) : "";
  return period && !item.name.toLowerCase().includes(period.toLowerCase()) ? `${item.name} · ${period}` : item.name;
}
export function teacherSlides(data: TeacherWrapped): Slide[] {
  return data.classes.flatMap(item => {
    const totals = WRAPPED_COPY.teacherTotals(item.combinedMinutes);
    const champions = item.ranking.filter(student => student.rank === 1 && student.minutes > 0);
    return [
      { key: `${item.classroomId}-totals`, tone: "forest" as Tone, label: `${item.name} totals`, content: <div className={styles.slideBody}>
        <span className={styles.slideIcon} aria-hidden="true"><Users size={26} /></span>
        <p className={styles.eyebrow}>{className(item).toUpperCase()} · {data.year}</p>
        <p className={styles.bigNumber} aria-hidden="true">{item.combinedMinutes}</p>
        <h2 className={styles.teacherHeadline}>{totals.headline}</h2>
        <p className={styles.joke}>{totals.detail}</p>
        <ul className={styles.miniStats}>
          <li><Toilet size={17} /><span>Restroom</span><strong>{minutes(item.restroomMinutes)}</strong></li>
          <li><Droplets size={17} /><span>Water</span><strong>{minutes(item.waterMinutes)}</strong></li>
        </ul>
      </div> },
      { key: `${item.classroomId}-ranking`, tone: "cream" as Tone, label: `${item.name} ranking`, content: <div className={`${styles.slideBody} ${styles.rankingBody}`}>
        <p className={styles.eyebrow}>{className(item).toUpperCase()}</p>
        <h2 className={styles.rankingTitle}>{WRAPPED_COPY.teacherRankingHeader}</h2>
        {champions.length > 0 && <p className={styles.champion}><Crown size={17} aria-hidden="true" />{WRAPPED_COPY.teacherChampion(champions.map(student => student.name).join(" & "), champions[0].minutes)}</p>}
        {item.ranking.length === 0 ? <p className={styles.empty}>No approved students in this class yet.</p>
          : <ol className={styles.ranking} data-wrapped-scroll="" tabIndex={0} aria-label={`Ranking for ${item.name}`}>
            {item.ranking.map(student => <li key={student.studentId} className={student.rank === 1 && student.minutes > 0 ? styles.first : undefined}><span className={styles.rank}>#{student.rank}</span><span className={styles.rankName}>{student.name}</span><strong>{minutes(student.minutes)}</strong></li>)}
          </ol>}
      </div> },
    ];
  });
}

/** Full-screen tap-through story: tap/swipe/arrow keys to move, Escape or X to close. */
export function WrappedStory({ slides, onClose }: { slides: Slide[]; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const titleId = useId();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  const next = useCallback(() => setIndex(current => { if (current >= slides.length - 1) { close.current(); return current; } return current + 1; }), [slides.length]);
  const back = useCallback(() => setIndex(current => Math.max(0, current - 1)), []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.focus({ preventScroll: true });
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); close.current(); return; }
      if (event.key === "ArrowRight") { event.preventDefault(); next(); return; }
      if (event.key === "ArrowLeft") { event.preventDefault(); back(); return; }
      if (event.key !== "Tab") return;
      const controls = Array.from(element.querySelectorAll<HTMLElement>('button:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(node => node.getClientRects().length > 0);
      const first = controls[0], last = controls.at(-1);
      if (!first || !last) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || !element.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !element.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      document.body.style.overflow = overflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [next, back]);

  const slide = slides[index];
  if (!slide) return null;
  const interactive = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest("button, a, [data-wrapped-scroll]"));
  return <div className={styles.backdrop} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={dialog} className={`${styles.story} ${styles[slide.tone]}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
      onPointerDown={event => { swipe.current = { x: event.clientX, y: event.clientY }; swiped.current = false; }}
      onPointerUp={event => {
        const start = swipe.current; swipe.current = null;
        if (!start || interactive(event.target)) return;
        const dx = event.clientX - start.x, dy = event.clientY - start.y;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { swiped.current = true; if (dx < 0) next(); else back(); }
      }}
      onClick={event => {
        if (swiped.current) { swiped.current = false; return; }
        if (interactive(event.target)) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX - box.left < box.width / 3) back(); else next();
      }}>
      <h1 id={titleId} className={styles.srOnly}>Your breaks, Wrapped</h1>
      <div className={styles.progress} aria-hidden="true">{slides.map((item, position) => <span key={item.key} className={position < index ? styles.done : position === index ? styles.current : undefined} />)}</div>
      <div className={styles.storyTop}>
        <span className={styles.brand}><Gift size={15} aria-hidden="true" />Your breaks, Wrapped</span>
        <button type="button" className={styles.close} aria-label="Close Your breaks, Wrapped" onClick={onClose}><X size={20} /></button>
      </div>
      <div key={slide.key} className={styles.slide} aria-live="polite" aria-atomic="true">
        <p className={styles.srOnly}>Slide {index + 1} of {slides.length}: {slide.label}</p>
        {slide.content}
      </div>
      <div className={styles.controls}>
        <button type="button" className={styles.navButton} aria-label="Previous slide" disabled={index === 0} onClick={back}><ChevronLeft size={20} /></button>
        <span className={styles.counter} aria-hidden="true">{index + 1} / {slides.length}</span>
        {index === slides.length - 1
          ? <button type="button" className={styles.doneButton} onClick={onClose}>Done</button>
          : <button type="button" className={styles.navButton} aria-label="Next slide" onClick={next}><ChevronRight size={20} /></button>}
      </div>
    </div>
  </div>;
}
