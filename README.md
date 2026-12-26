# Moment Arm for Hevy

**Tuck, straddle, full: every calisthenics variation you log in Hevy, on one line.**

In calisthenics you rarely add plates. You make the lever longer. Hevy files each variation as its own exercise, so every time you get stronger the graph starts again from a three-second hold. Moment Arm weighs each position and puts all of them on one line, from the first tuck to the full lever.

![The same sets, as three separate graphs and as one line](docs/one-line.png)

## What it does

- **One thing this week.** The page opens on a decision, with the graph that led to it: try the variation you are strong enough for and have never logged, go back to the dose of your best weeks, make a set harder, or change nothing. The rules are the same for everybody and written under the button. The button saves the matching session to Hevy.
- **One line per movement.** Front lever, planche, back lever, L-sit, pull-ups, dips, push-ups, handstand push-ups, single-leg squats. Assisted, plain and weighted reps meet on the same line, and so do tuck, advanced tuck, straddle and full.
- **Checked on your own past.** Your last sixty sessions are hidden one by one, and each best set is guessed from the days before it. The page shows how far off it was, and says so when "same as last time" does just as well.
- **First times.** How ready the line said you were, the day before you first logged each variation.
- **Good for today.** What that line says you could hold or lift right now, across the ladder. It is meant to be tested.
- **A date, or an honest no.** When the last ten weeks clearly go up, a range for the next mark. When they do not, the page says so.
- **What worked before.** Your best six weeks next to your last six: sessions a week, seconds held a week.
- **Next session.** A short plan from where the line stands, written to Hevy as a routine if you say yes.
- **Your year as a picture.** Every line from January to now on one image, to keep or to share.
- **A body you can move.** Drag the feet and watch the moment arm, and the load, change.

## How it uses the Hevy API

| Request | Why |
| --- | --- |
| `GET /v1/user/info` | Username, and kilos or pounds |
| `GET /v1/exercise_templates` | To find the calisthenics exercises by name, custom ones included |
| `GET /v1/exercise_history/{id}` | Sets of those exercises only. The rest of the log is never asked for |
| `GET /v1/body_measurements` | Weigh-ins, because your body is the load |
| `POST /v1/routines` | The next session, after you confirm |
| `POST /v1/exercise_templates` | Only if your account has no exercise for a variation in that session, and only after the page has said so |

## Where the numbers come from

1. **What a position weighs.** A model of the body (segment masses, lengths and centres of mass from de Leva, 1996) gives the torque at the shoulders in any position. A tuck comes out at 64% of the full lever, an advanced tuck at 77%, a straddle at 89%. For pull-ups and dips, what moves is the body minus forearms and hands. Push-up shares were read on force plates (Ebben and others, 2011; Suprak and others, 2011).
2. **What a hold is worth.** Rohmert's endurance curve (1960) says what share of your maximum a hold of a given length uses. Load divided by share gives one strength for any variation. Reps use Epley's rule.
3. **What is yours.** When two variations were trained close together, your own sets correct the ladder. It starts at plain physics and moves only as far as the evidence goes.

The tests build athletes whose true strength is known, write their logbooks with noise, tired sets and changes of variation, and check that the line finds the truth again (within about 2% of a full lever) and that the date ranges, meant to hold eight times out of ten, do so. On those athletes, half of the guesses about a past session land within 2 seconds, and a variation they have never logged is judged within 12% of what it takes.

**What it cannot see:** form, and how far from failure you stopped. Marks drawn as dotted lines are coaches' rules of thumb, not measurements.

## Privacy

There is no database. Tokens sit in the visitor's own browser in a cookie sealed with AES-GCM; the server passes on the six requests above and keeps nothing. No analytics, no third-party script, font or image. (Netlify’s free plan adds its own badge in the corner of the page; it is served from the same address and does nothing unless you press it.) See `public/privacy.html`.

## Run it

Everything is plain JavaScript, with nothing to install.

```sh
node --test                    # 48 tests
node server/node.js --mock     # the connected page, with a stand-in for Hevy and a made-up athlete
```

With a real Hevy app, set `HEVY_CLIENT_ID` and `HEVY_CLIENT_SECRET`, and give Hevy the redirect address `https://your-address/oauth/callback`. `netlify.toml` holds everything Netlify needs to host it; `main.js` runs the same thing on Deno.

```
public/js/body.js       the body model
public/js/strength.js   holds and reps to one number
public/js/catalog.js    variations, and how to recognise them by name
public/js/logbook.js    from Hevy's history to sessions, and the personal corrections
public/js/trend.js      the line, its pace, the dates, the best stretch
public/js/plan.js       the next session
public/js/week.js       the one thing to do this week, and the rules that pick it
public/js/check.js      past sessions, guessed from the days before them
public/js/overview.js   the small graphs, and the year
server/app.js           sign-in and the short list of requests
```

## Who made it

Sobre Apps is one person who trains street workout, working with Claude (Anthropic) as coding agent. Claude wrote the code, the tests and the texts.

Moment Arm is an independent companion. It is not made, operated or endorsed by Hevy.

MIT licence. Typeface: Sofia Sans, SIL Open Font License.
