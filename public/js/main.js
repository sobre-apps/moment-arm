import { h, keep } from './dom.js';
import { FAMILIES, family, variation } from './catalog.js';
import { readLog } from './logbook.js';
import { reports } from './report.js';
import { makeChart } from './chart.js';
import { leverPanel } from './lever-panel.js';
import { sample } from './sample.js';
import { connect, loadAthlete, saveRoutine } from './hevy.js';
import { sessionName } from './plan.js';
import { week } from './week.js';
import { evidence } from './evidence.js';
import { check } from './check.js';
import { spark, period, yearInLines } from './overview.js';
import { picture, yearPicture } from './picture.js';
import { missPlot } from './miss-plot.js';
import { levelText, setText, kgText, date, plural, percent, inText, exerciseName } from './words.js';

const app = document.getElementById('app');
const who = document.getElementById('who');
const hero = document.getElementById('hero');

const state = {
  athlete: null, all: [], picked: null, joined: true,
  weights: [], overrides: {}, height: keep.get('height', 1.75), bodyKg: keep.get('body', null),
};

// ------------------------------------------------------------------ pieces

const unit = () => state.athlete.user.weight_unit === 'lbs' ? 'lbs' : 'kg';

/** A quiet button that makes a picture, says what became of it, then gets its name back. */
function pictureButton(label, make) {
  const b = h('button.quiet.share', { type: 'button', onclick: async () => {
    b.disabled = true;
    try { b.textContent = await make(label); } catch { b.textContent = 'The picture could not be made here'; }
    setTimeout(() => { b.textContent = label; b.disabled = false; }, 2600);
  } }, label);
  return b;
}
const owner = () => (state.athlete.sample ? 'Sample log' : state.athlete.user.username);

function rack() {
  const live = state.all.filter((r) => !r.empty);
  const dates = period(live, Date.now());
  const rows = live.map((r) => h('li', h('button.rail', { type: 'button', 'aria-current': r.fam.id === state.picked ? 'true' : null, onclick: () => pick(r.fam.id) },
    h('span.rail-name', r.fam.name), h('span.rail-tag', levelText(r.fam, r.level, r.fit, r.kg, unit()).tag), spark(r, dates))));
  const y = yearInLines(live, { now: Date.now(), weights: state.weights, bodyKg: state.bodyKg, unit: unit() });
  const none = state.all.filter((r) => r.empty).map((r) => r.fam);
  const legs = none.some((f) => f.id === 'one-leg');
  const others = none.filter((f) => f.id !== 'one-leg').map((f) => f.name.toLowerCase());
  return h('nav.rack', { 'aria-label': 'Your lines' },
    h('ul', rows),
    y ? h('p.rack-year', pictureButton(`Save your ${y.year} as a picture`, (label) => yearPicture(y, owner(), label))) : null,
    legs ? h('p.panel-note', 'Legs: no sets found. We are not saying anything.') : null,
    others.length ? h('p.panel-note', `Not in the log yet: ${others.join(', ')}.`) : null);
}

/** One thing to do, before any graph. */
function weekBlock() {
  const w = week(state.all, Date.now(), unit());
  const go = (r) => () => {
    pick(r.fam.id); // on a phone this already goes to the line
    if (innerWidth >= 900) app.querySelector('.layout').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return h('section.week', { 'aria-labelledby': 'week-title' },
    h('div.week-main',
      h('h2', { id: 'week-title' }, w.title),
      h('p.week-why', w.why),
      w.r ? h('p.actions',
        h('button.button', { type: 'button', onclick: () => openSave(w.r) }, 'Save its next session to Hevy'),
        h('button.quiet', { type: 'button', onclick: go(w.r) }, 'See the line')) : null,
      h('p.panel-note', 'One thing a week, picked by the same rules for everyone: first what you can do and never tried, then a line that slowed down while you trained it less, then the closest mark.')),
    h('div.week-side', evidence(w, Date.now()),
      w.also.length ? h('ul', w.also.map((a) => h('li', h('button.also', { type: 'button', onclick: go(a.r) }, a.text)))) : null));
}

function nextText(r) {
  const name = r.next && (r.fam.kind === 'hold' && r.next.variation ? exerciseName(r.fam, r.next.variation) : r.next.name);
  if (r.capped) {
    return r.fam.kind === 'hold'
      ? ['Time to lengthen the lever', 'Your holds are past 30 seconds. That trains endurance, and it can no longer show strength: move to a harder position.']
      : ['Time for a harder variation', 'Your sets are past 20 reps. That trains endurance, and it can no longer show strength: move up, or add weight.'];
  }
  if (!r.next) return ['Top of this ladder', 'There is no harder mark on this line. Whatever you add from here is yours to name.'];
  if (r.stale) return [name, `Last trained ${date(r.last.t)}. Two or three sessions will say where you stand again.`];
  if (!r.eta) return [name, 'Not enough recent sessions to see a pace yet. Five sessions over three weeks is the minimum.'];
  if (r.eta.flat) return [name, 'The last ten weeks do not clearly go up, so there is no honest date to give.'];
  if (r.eta.far) return [name, 'More than a year away at the pace of the last ten weeks.'];
  if (r.eta.soon) return [name, 'Any day now, at the pace of the last ten weeks. Test it fresh.'];
  if (r.eta.late - r.eta.early > 365 * 86400000) return [name, `Not before ${date(r.eta.early)} at the pace of the last ten weeks, which is too uneven to give an end date.`];
  return [name, `Between ${date(r.eta.early)} and ${date(r.eta.late)}, at the pace of the last ten weeks.`];
}

function chartBlock(r) {
  const plot = h('div.plot');
  const tip = h('div.tip', { hidden: true });
  const caption = h('p.panel-note');
  const say = () => {
    const n = r.panels.length;
    caption.textContent = state.joined
      ? (n > 1 ? 'The same sets, weighed by what each one loads. Darker dots are harder variations.' : 'Every session on this line. Log a harder variation and it carries on from here.')
      : (n > 1 ? `${plural(n, 'exercise')}, ${plural(n, 'graph')}. Each one starts again from the bottom.` : 'One exercise so far, so both views look alike.');
  };
  const turn = (joined, length) => {
    state.joined = joined; chart.show(joined, length); say();
    options.forEach((b, i) => b.setAttribute('aria-pressed', String(joined === (i === 0))));
  };
  const options = [['One line', true], ['The way Hevy files it', false]].map(([text, joined]) => h('button', {
    type: 'button', 'aria-pressed': String(state.joined === joined), onclick: () => { shown = true; turn(joined); },
  }, text));
  // The first time a line comes into view, it is put together from Hevy's graphs.
  if (!shown && r.panels.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    state.joined = false;
    options.forEach((b, i) => b.setAttribute('aria-pressed', String(i === 1)));
    const eye = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      eye.disconnect();
      setTimeout(() => { if (!shown && plot.isConnected) { shown = true; turn(true, 1700); } }, 1300);
    }, { threshold: 0.65 });
    eye.observe(plot);
  }
  const headline = levelText(r.fam, r.level, r.fit, r.kg, unit());
  const chart = makeChart(plot, {
    points: r.points, line: r.line, marks: r.marks, ahead: r.ahead, panels: r.panels,
    summary: `${r.fam.name}: ${headline.big} ${headline.rest}. ${plural(r.sessions.length, 'session')} from ${date(r.sessions[0].t)} to ${date(r.last.t)}.`,
  }, {
    joined: state.joined,
    onHover(hit) {
      tip.hidden = !hit;
      if (!hit) return;
      const v = r.fam.kind === 'hold' ? percent(hit.p.value) : levelText(r.fam, hit.p.value, r.fit, r.kg, unit()).tag;
      tip.replaceChildren(h('b', hit.p.text), h('span', state.joined ? v : r.panels[hit.p.panel].title));
      const w = plot.clientWidth;
      tip.style.left = `${Math.min(w - 90, Math.max(90, hit.x))}px`;
      tip.style.top = `${hit.y}px`;
      tip.classList.toggle('below', hit.y < 70);
    },
  });
  say();
  plot.append(tip);
  const table = h('details.table', h('summary', 'Read it as a table'), h('div.scroll', { tabIndex: 0, role: 'region', 'aria-label': `${r.fam.name}, sets as a table` }, h('table',
    h('thead', h('tr', h('th', 'Day'), h('th', 'Best set'), h('th', 'Worth'), h('th', r.fam.kind === 'hold' ? 'Seconds held' : 'Reps'))),
    h('tbody', [...r.sessions].reverse().slice(0, 40).map((s) => h('tr', h('td', date(s.t)), h('td', setText(s.best, r.fam, unit())),
      h('td', r.fam.kind === 'hold' ? percent(s.value) : levelText(r.fam, s.value, r.fit, r.kg, unit()).tag), h('td', String(s.work))))))));
  const share = pictureButton('Save as a picture', (label) => picture(r, headline, owner(), label));
  return { block: h('div.chart-block', h('div.switch', { role: 'group', 'aria-label': 'How to show the sets' }, options), plot, caption, h('div.under', table, share)), chart };
}

const dose = (b) => (b.seconds ? `${b.sets} × ${b.seconds} s` : `${b.sets} × ${b.reps}`);
/** One block of a plan on one line: "4 × 10 s advanced tuck", "4 × 5 at +20 kg". */
function doseText(r, b) {
  const v = variation(r.fam.id, b.variation);
  if (b.kg) return dose(b) + (v.assist ? ` with ${kgText(b.kg, unit())} of help` : ` at +${kgText(b.kg, unit())}`);
  return `${dose(b)} ${inText(r.fam.kind === 'hold' ? v.name : exerciseName(r.fam, b.variation))}`;
}

function planBlock(r) {
  const items = (r.plan || []).map((b) => {
    const v = variation(r.fam.id, b.variation);
    const load = b.kg ? (v.assist ? ` with ${kgText(b.kg, unit())} of help` : ` at +${kgText(b.kg, unit())}`) : '';
    const name = v.added || v.assist ? r.fam.name + 's' : r.fam.kind === 'hold' ? exerciseName(r.fam, b.variation) : exerciseName(r.fam, b.variation).replace(/(-up|dip|squat)(?=,|$)/i, '$1s');
    const why = b.test ? 'First, while you are fresh. This is the next mark.' : b.taste ? `First, while you are fresh. You should be good for about ${b.seconds ? `${Math.round(b.max)} s` : plural(b.max, 'rep')}.`
      : b.seconds ? `You should be good for about ${Math.round(b.max)} s. Stopping early keeps every set clean.`
        : b.max ? `You should be good for about ${plural(b.max, 'rep')}. Leave two in the tank.` : 'Leave two reps in the tank.';
    return h('li', h('p.dose', h('strong', dose(b)), ' ', inText(name) + load), h('p.panel-note', why));
  });
  const button = h('button.button', { type: 'button', onclick: () => openSave(r) }, 'Save as a Hevy routine');
  return h('section.panel', h('h3', 'Next session'), h('ul.plan', items), button);
}

function lessonBlock(r) {
  const l = r.lesson;
  if (!l || !l.best) return null;
  const hold = r.fam.kind === 'hold';
  const n = (x) => (x < 10 ? (Math.round(x * 10) / 10).toString() : String(Math.round(x)));
  const rows = [
    ['Sessions a week', l.best.perWeek, l.last.perWeek, ''],
    [hold ? 'Seconds held a week' : 'Reps a week', l.best.work, l.last.work, ''],
  ];
  const gain = hold ? `${Math.round(l.best.gain * 100)} points` : percent(l.best.gain / Math.max(0.1, r.level));
  const lead = l.sessions >= 1.3 && l.work >= 1.3 ? 'You trained it more often, and for longer.' : l.sessions >= 1.3 ? 'You trained it more often.' : 'You did more work each week.';
  const bar = (v, max, cls) => h('span.bar', { 'aria-hidden': 'true' }, h('span.' + cls, { style: `width:${(v / max) * 100}%` }));
  return h('section.panel', h('h3', 'What worked before'),
    h('p', `Your best six weeks on this line were ${date(l.best.start, new Date(l.best.start).getUTCFullYear() !== new Date(l.best.end).getUTCFullYear())} to ${date(l.best.end)}: up ${gain}. ${lead}`),
    h('table.compare', h('thead', h('tr', h('td'), h('th', 'Best six weeks'), h('th', 'Last six weeks'))),
      h('tbody', rows.map(([name, a, b]) => { const m = Math.max(a, b) || 1; return h('tr', h('th', { scope: 'row' }, name), h('td', n(a), bar(a, m, 'then')), h('td', n(b), bar(b, m, 'now'))); }))),
    h('p.panel-note', 'A log shows what went together, not what caused it. It is still the first thing to try again.'));
}

/** What the line promises across the ladder. Meant to be tested, and proved wrong. */
function todayBlock(r) {
  const rows = r.today.map((x) => {
    const v = variation(r.fam.id, x.variation);
    const name = x.kg ? `+${kgText(x.kg, unit())}` : r.fam.kind === 'hold' ? v.name : exerciseName(r.fam, x.variation);
    const none = x.seconds !== undefined ? x.seconds < 2 : x.reps < 1;
    const value = none ? 'not yet' : x.seconds !== undefined ? `${x.seconds} s${x.more ? ' or more' : ''}` : `${plural(x.reps, 'rep')}${x.more ? ' or more' : ''}`;
    const never = !none && !r.used.has(x.variation);
    return h('div' + (none ? '.none' : ''), h('dt', name, never ? h('small', ' never logged') : null), h('dd', value));
  });
  return h('section.panel', h('h3', 'Good for today'), h('dl.firsts', rows),
    h('p.panel-note', 'One all-out set, rested, with clean form. If a test disagrees, log it: the line moves.'));
}

/** Pull-ups, push-ups and the rest: the kilos that really move. */
function movingBlock(r) {
  if (!r.kg) return null;
  const s = r.last.best, v = variation(r.fam.id, s.variation);
  const you = (v.added ? s.load - (s.kg * r.fam.weight) / s.bodyKg : v.assist ? v.load : v.load) * r.kg;
  if (v.basis === 'rule') return null;
  const plates = v.added ? s.kg * r.fam.weight : 0, help = v.assist ? s.kg : 0;
  const all = Math.max(r.kg + plates, you + plates);
  const part = (kg, cls) => kg > 0 ? h('span.' + cls, { style: `width:${(kg / all) * 100}%` }) : null;
  const share = Math.round((you / r.kg) * 100);
  const why = {
    pull: 'everything but your forearms and hands', dip: 'everything but your forearms and hands', hspu: v.id === 'hspu' || v.id === 'weighted' ? 'everything but your forearms and hands' : 'your feet carry the rest',
    'push-up': 'your feet carry the rest', 'one-leg': v.id === 'squat' ? 'shared between two legs' : 'everything but the shin and foot you stand on',
  }[r.fam.id];
  return h('section.panel', h('h3', 'What you are moving'),
    h('div.load', { 'aria-hidden': 'true' }, part(you - help, 'load-you'), part(help, 'load-help'), part(plates, 'load-plates')),
    h('p', h('b', `${kgText(Math.round(you - help + plates), unit())}`), ` in your last best set: ${kgText(Math.round(you), unit())} of you (${share}%, ${why})`, plates ? `, and ${kgText(s.kg, unit())} of plates.` : help ? `, minus ${kgText(help, unit())} of help.` : '.'));
}

/** The line, tested on what this athlete has already done. */
function checkBlock(r) {
  const c = r.check;
  if (!c) return null;
  const hold = r.fam.kind === 'hold';
  const u = (n) => (hold ? `${n} s` : plural(n, 'rep'));
  const lead = c.half === c.most ? `Eight guesses out of ten were ${c.most ? `within ${u(c.most)}` : 'exact'}.`
    : `Half of the guesses were ${c.half ? `within ${u(c.half)}` : 'exact'}, eight out of ten within ${u(c.most)}.`;
  const wide = c.most > (hold ? 7 : 4) ? ' That is a lot: trust the direction of this line, not its numbers.' : '';
  const than = !c.repeat ? null : c.repeat.line < c.repeat.same * 0.9
    ? `Guessing “same as last time” would have been further off: by ${u(Math.round(c.repeat.same * 10) / 10)} on average, against ${u(Math.round(c.repeat.line * 10) / 10)}.`
    : 'For a set you repeat, “same as last time” guesses about as well. What the line adds is the rest: positions you have not logged yet.';
  return h('section.panel', h('h3', 'Checked on your own past'),
    h('p', `Your last ${c.tries.length} sessions were hidden one by one, and each best set was guessed from the days before it. ${lead}${wide}`),
    missPlot(c.tries.map((x) => x.miss), hold),
    than ? h('p.panel-note', than) : null);
}

/** Each variation's first day, and how ready the line said the athlete was the day before. */
function firstsBlock(r) {
  const seen = new Map((r.check?.firsts || []).map((f) => [f.variation, f]));
  const list = r.fam.kind === 'hold' ? r.firsts.map((f) => ({ v: f.variation, t: f.t, share: seen.get(f.variation.id)?.share }))
    : [...seen.values()].map((f) => ({ v: variation(r.fam.id, f.variation), t: f.t, share: f.share }));
  if (!list.length || (list.length < 2 && !list[0].share)) return null;
  const known = list.filter((x) => x.share);
  const mean = known.reduce((s, x) => s + x.share, 0) / (known.length || 1);
  const habit = known.length < 2 ? '' : mean > 1.08 ? ' You tend to move up late, with strength to spare.' : mean < 0.9 ? ' You tend to move up early.' : ' You move up about when the line says you can.';
  return h('section.panel', h('h3', 'First times'),
    h('dl.firsts', list.map((x) => h('div', h('dt', r.fam.kind === 'hold' ? x.v.name : exerciseName(r.fam, x.v.id), h('small', ` ${date(x.t)}`)), h('dd', x.share ? `${percent(x.share)} ready` : 'start of the log')))),
    known.length ? h('p.panel-note', `How ready the line said you were the day before, when it had never seen that variation. 100% is what it takes.${habit}`) : null);
}

function readingBlock() {
  const log = state.log;
  const label = (value) => { const [f, v] = value.split('/'); return `${family(f).name}: ${variation(f, v).name}`; };
  const choices = (current) => [
    h('option', { value: 'off', selected: current === 'off' }, 'Leave it out'),
    ...FAMILIES.map((f) => h('optgroup', { label: f.name }, f.variations.map((v) => h('option', { value: `${f.id}/${v.id}`, selected: current === `${f.id}/${v.id}` }, v.name)))),
  ];
  const change = (id) => (e) => {
    state.overrides = { ...state.overrides, [id]: e.target.value };
    if (!state.athlete.sample) keep.set('overrides', state.overrides);
    refresh(); render(false);
  };
  const row = (x, current) => h('li', h('label', h('span.ex', x.title, h('small', ` ${plural(x.sets, 'set')}`)), h('select', { onchange: change(x.id), 'aria-label': `Where ${x.title} goes` }, choices(current))), x.reason ? h('p.panel-note', x.reason.charAt(0).toUpperCase() + x.reason.slice(1) + '.') : null);
  return h('details.reading', h('summary', h('h2', 'How your log was read'), h('span', `${plural(log.placed.length, 'exercise')} on the lines, ${log.aside.length} left out`)),
    h('p', 'Names are read automatically. If one landed in the wrong place, move it: everything above is worked out again.'),
    h('ul.map', log.placed.map((p) => row(p, `${p.family}/${p.variation}`))),
    log.aside.length ? [h('h3', 'Left out on purpose'), h('ul.map', log.aside.map((p) => row(p, 'off')))] : null);
}

function methodBlock(r) {
  const f = r.fit;
  const own = r.fam.kind === 'hold'
    ? (f.evidence >= 4 && Math.abs(f.steep - 1) >= 0.06
      ? `Your own sets say the ladder is ${Math.round(Math.abs(f.steep - 1) * 100)}% ${f.steep > 1 ? 'steeper' : 'gentler'} for you than plain physics (${plural(f.evidence, 'comparison')} between variations trained close together), so the line uses that.`
      : f.evidence >= 4 ? `Your own sets agree with the physics: ${plural(f.evidence, 'comparison')} between variations trained close together.` : 'As you train two variations in the same weeks, your own sets correct the physics.')
    : f.evidence >= 3 && Math.abs(f.perRep - 30) >= 1.5 ? `For you, one more rep is worth ${(100 / f.perRep).toFixed(1)}% of the load (the usual figure is 3.3%), from ${plural(f.evidence, 'comparison')} between heavy and long sets.` : 'One more rep counts for 3.3% of the load, the usual rule, until your own heavy and long sets say otherwise.';
  return h('details.reading', h('summary', h('h2', 'Where the numbers come from'), h('span', 'And what they cannot tell you')),
    h('div.method',
      h('h3', 'What a position weighs'),
      h('p', 'For levers, planches and L-sits, the page keeps a small model of a body: how heavy each part is, how long, and where its weight sits. Straighten the legs and that weight moves away from the shoulders. The distance is the moment arm, and it sets the load. Positions are taken strict: thighs vertical in an advanced tuck, legs 100 degrees apart in a straddle. For pull-ups and dips, what moves is you minus your forearms and hands, plus or minus the plates. Push-ups use shares read on force plates.'),
      h('h3', 'What a hold is worth'),
      h('p', 'A short hold uses nearly all your strength, a long one a smaller share. That curve has been measured since 1960. It lets a 15-second advanced tuck and a 4-second straddle land on the same height. Beyond 30 seconds, or 20 reps, a set says more about endurance than strength, so it stops counting for more.'),
      h('h3', 'What is yours'),
      h('p', own),
      h('h3', 'What it cannot see'),
      h('p', 'Form. A piked straddle or bent arms load less than the page thinks. It also takes your best set of the day as a real effort: if you always stop far from failure, the line sits a little low. Dotted marks are coaches’ rules of thumb, not measurements. Dates are a range from your own pace: tried on simulated logs, eight real dates out of ten fell inside it. Two did not.'),
      h('h3', 'Sources'),
      h('ul.sources',
        h('li', 'Body segments: P. de Leva, “Adjustments to Zatsiorsky-Seluyanov’s segment inertia parameters”, J. Biomechanics, 1996.'),
        h('li', 'Hold times: W. Rohmert, 1960, as given by T. Bernard, University of South Florida, moved 4 s so that a clean 2 s counts as a maximum.'),
        h('li', 'Push-ups: Ebben and others, 2011, and Suprak and others, 2011.'),
        h('li', 'Reps: B. Epley’s rule, 1985.'))));
}

// ------------------------------------------------------------------ dialogs

function openSave(r) {
  const live = !state.athlete.sample;
  const chosen = new Set([r.fam.id]);
  const parts = () => state.all.filter((x) => chosen.has(x.fam.id)).map((x) => ({ fam: x.fam, plan: x.plan }));
  const missing = () => parts().flatMap(({ fam, plan }) => [...new Set(plan.map((b) => b.variation))].filter((v) => !templateFor(fam, v)).map((v) => ({ fam, v })));
  const text = h('p'), extra = h('p'), status = h('p.status', { role: 'status' });
  const leave = h('button.quiet', { type: 'button', onclick: () => dialog.close() }, live ? 'Cancel' : 'Keep looking around');
  const go = h('button.button', { type: 'button' }, 'Create the routine');
  const say = () => {
    text.textContent = `One routine called “${sessionName(parts().map((p) => p.fam))}” will be added to your Hevy account. Nothing you already have is changed.`;
    const m = missing();
    extra.hidden = !m.length;
    extra.textContent = m.length ? `Your account has no exercise for this yet, so it will be created too: ${m.map((x) => exerciseName(x.fam, x.v)).join(', ')}.` : '';
  };
  const others = state.all.filter((x) => !x.empty && x.fam.id !== r.fam.id);
  const more = others.length ? h('fieldset.more', h('legend', 'Train something else the same day?'), others.map((x) => h('label',
    h('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) chosen.add(x.fam.id); else chosen.delete(x.fam.id); say(); } }),
    h('span', h('b', x.fam.name), ' ', x.plan.map((p) => doseText(x, p)).join(', '))))) : null;
  const dialog = h('dialog.dialog',
    h('h2', live ? 'Save to Hevy' : 'This is the sample log'),
    h('p.dialog-plan', h('b', r.fam.name), ' ', r.plan.map((p) => doseText(r, p)).join(', ')),
    live ? [more, text, extra] : h('p', 'Connect your own Hevy account and this button writes the session there as a routine, ready to start.'),
    status,
    h('div.actions', live ? go : h('a.button', { href: 'login' }, 'Connect Hevy'), leave));
  if (live) say();
  go.addEventListener('click', async () => {
    go.disabled = true; more?.setAttribute('disabled', ''); status.textContent = 'Saving…';
    try {
      await saveRoutine({ parts: parts(), title: sessionName(parts().map((p) => p.fam)), missing: missing(), templateFor, nameOf: exerciseName, athlete: state.athlete });
      status.textContent = 'Saved. Open Hevy: it is at the top of your routines.';
      go.remove(); leave.textContent = 'Close'; leave.focus();
    } catch (err) {
      status.textContent = err.message; go.disabled = false; more?.removeAttribute('disabled');
    }
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog); dialog.showModal();
}
/** The exercise the athlete already logs for this variation, most used first. */
function templateFor(fam, v) {
  const mine = state.log.placed.filter((p) => p.family === fam.id && p.variation === v).sort((a, b) => b.sets - a.sets)[0];
  return mine?.id || state.athlete.library?.[`${fam.id}/${v}`] || null;
}

// ------------------------------------------------------------------ page

let current = null;
let shown = false; // has the first line been put together yet?

function detail() {
  const r = state.all.find((x) => x.fam.id === state.picked);
  r.check ??= check(r.sessions, r.sets, r.fam);
  const head = levelText(r.fam, r.level, r.fit, r.kg, unit());
  const [mark, when] = nextText(r);
  const { block, chart } = chartBlock(r);
  current?.destroy(); current = chart;
  const lever = r.fam.kind === 'hold'
    ? h('section.panel', h('h3', 'What you are holding'), leverPanel({
      fam: r.fam, start: r.last.best.variation, bodyKg: r.kg || 75, heightM: state.height,
      onHeight: (m) => { state.height = m; keep.set('height', m); },
    }))
    : null;
  return h('article.line', { 'aria-labelledby': 'line-title' },
    h('header.line-head',
      h('h2', { id: 'line-title' }, h('span.line-name', r.fam.name), h('span.line-big', head.big), h('span.line-rest', head.rest)),
      h('div.line-side', h('p', h('b', 'Last session'), `${setText(r.last.best, r.fam, unit())}, ${date(r.last.t, false)}`), h('p', h('b', 'Next: ' + inText(mark)), when))),
    block,
    h('div.panels', h('div.col', planBlock(r), lever, r.fam.kind === 'reps' ? movingBlock(r) : null, firstsBlock(r)), h('div.col', todayBlock(r), checkBlock(r), lessonBlock(r))),
    readingBlock(), methodBlock(r));
}

function render(focus) {
  app.replaceChildren(...[
    state.athlete.sample ? h('p.banner', h('b', 'Sample log.'), ' A made-up athlete, 58 weeks of training. Your own log gets exactly the same treatment.') : null,
    weekBlock(), h('div.layout', rack(), detail())].filter(Boolean));
  if (focus) document.getElementById('line-title')?.scrollIntoView({ block: 'nearest' });
}

function pick(id) {
  state.picked = id; state.joined = true; shown = true;
  if (!state.athlete.sample) keep.set('picked', id);
  render(false);
  if (innerWidth < 900) app.querySelector('.line').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  app.querySelector('.rail[aria-current]')?.focus({ preventScroll: true });
}

function refresh() {
  const a = state.athlete;
  const weights = a.weights.map((w) => ({ t: Date.parse(w.date + 'T12:00:00Z'), kg: w.weight_kg })).filter((w) => w.kg > 0);
  state.log = readLog({ templates: a.templates, history: a.history, weights, bodyKg: state.bodyKg, overrides: state.overrides });
  state.weights = weights;
  state.all = reports(state.log, { now: Date.now(), weights, bodyKg: state.bodyKg, unit: unit() });
  const usable = state.all.filter((r) => !r.empty);
  if (!usable.some((r) => r.fam.id === state.picked)) {
    state.picked = (usable.find((r) => r.panels.length > 1) || usable[0])?.fam.id ?? null;
  }
}

function heroFigure() {
  const panel = leverPanel({ fam: family('front-lever'), start: 'tuck', bodyKg: 75, heightM: 1.75, compact: true });
  document.getElementById('hero-figure').replaceChildren(panel);
  setTimeout(() => panel.go('full'), 700);
}

function nothing() {
  app.replaceChildren(h('div.empty',
    h('h2', 'No calisthenics in this log yet'),
    h('p', 'Moment Arm looks for pull-ups, dips, push-ups, handstand push-ups, levers, planches, L-sits and pistols. Log one of them in Hevy, or create a custom exercise such as “Tuck front lever” with a duration, then come back.'),
    h('p.actions', h('button.button', { type: 'button', onclick: () => start(sample()) }, 'See what it looks like with a sample log'))));
}

function start(athlete) {
  state.athlete = athlete;
  state.overrides = athlete.sample ? {} : keep.get('overrides', {});
  if (!athlete.sample) state.picked = keep.get('picked', null);
  refresh();
  who.replaceChildren(athlete.sample
    ? h('a.button.small', { href: 'login' }, 'Connect Hevy')
    : h('span', athlete.user.username, ' ', h('a.quiet', { href: 'logout' }, 'Disconnect')));
  hero.hidden = !athlete.sample;
  if (!state.picked) nothing(); else render(false);
}

const NOTES = {
  declined: 'You said no on Hevy’s page, so nothing was connected. The sample log is still here.',
  again: 'Hevy’s answer could not be checked. Try connecting once more.',
  setup: 'The connection to Hevy is not open yet. The sample log works in the meantime.',
};
function notice() {
  const key = Object.keys(NOTES).find((k) => new URLSearchParams(location.search).has(k));
  // Some hosts carry the sign-in code over to this address. It is used up, and has no business here.
  if (location.search) history.replaceState(null, '', location.pathname);
  if (key) hero.before(h('p.note', { role: 'status' }, NOTES[key]));
}

async function main() {
  notice();
  heroFigure();
  start(sample());
  const session = await connect();
  if (!session) return;
  hero.hidden = true;
  const bar = h('p.loading', { role: 'status' }, 'Reading your bodyweight sets from Hevy…');
  app.replaceChildren(bar);
  try {
    start(await loadAthlete(session, (text) => { bar.textContent = text; }));
  } catch (err) {
    app.replaceChildren(h('div.empty', h('h2', 'Hevy did not answer as expected'), h('p', err.message), h('p.actions', h('a.button', { href: 'login' }, 'Connect again'))));
  }
}
main();
