import { For, Show, createMemo } from 'solid-js';
import { FTP_TEST_RIDE_ID, getRide } from '../domain/library';
import { plannedTss } from '../domain/plan';
import { PROGRAMS, WEEK_KIND_LABEL, getProgram } from '../domain/programs';
import type { Ride } from '../domain/ride';
import { formatClock } from '../domain/format';
import {
  currentWeek,
  nextPlanned,
  planCounts,
  plannedStatus,
  setSkipped,
  state,
  type PlannedStatus,
} from '../state/store';
import type { ActivePlan } from '../state/types';
import { href, rideHref, swapHref } from '../router';
import { canSwap } from '../domain/swap';
import { cx } from '../lib/cx';
import { FtpSuggestionCard } from '../components/FtpSuggestionCard';
import { FitnessSummaryCard } from '../components/FitnessSummaryCard';
import { Page } from '../ui/Page';
import { Card, SectionTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { FtpForm } from '../components/FtpForm';
import { RideWheel } from '../components/RideWheel';
import { StartRideButton } from '../components/StartRideButton';
import styles from './TodayPage.module.css';

/** The next planned ride, with its place in the plan. */
function upNext(plan: ActivePlan) {
  const next = nextPlanned(plan);
  const ride = next ? getRide(next.planned.rideId) : undefined;
  if (!next || !ride) return null;
  const before = plan.weeks.slice(0, next.week - 1).reduce((sum, w) => sum + w.rides.length, 0);
  return {
    ...next,
    ride,
    /** 1-based position among all the plan's rides. */
    stage: before + next.index + 1,
    inWeek: plan.weeks[next.week - 1]?.rides.length ?? 0,
  };
}

export function TodayPage() {
  const next = createMemo(() => (state.plan ? upNext(state.plan) : null));

  return (
    <Page title="Today" header={<TodayHeader next={next()} />}>
      <Show when={next()}>
        {(n) => (
          <div class={styles.start}>
            <Show when={canSwap(n().ride)}>
              <Button class={styles.round} href={href(swapHref(n().week, n().index))}>
                Swap
              </Button>
            </Show>
            <div class={styles.startMain}>
              <StartRideButton
                rideId={n().ride.id}
                planRef={{ planId: state.plan!.id, week: n().week, index: n().index }}
                label="Start ride"
              />
            </div>
            <Button class={styles.round} onClick={() => setSkipped(n().week, n().index, true)}>
              Skip
            </Button>
          </div>
        )}
      </Show>

      <Show when={state.settings.ftp === null}>
        <Card>
          <div class={styles.stack}>
            <h2 class={styles.cardTitle}>Set your FTP</h2>
            <p class={styles.muted}>
              Every zone's watt range comes from your FTP. Enter your last known number, or take the
              test first.
            </p>
            <FtpForm />
            <a class={styles.inlineLink} href={href(rideHref(FTP_TEST_RIDE_ID))}>
              Don't know it? Take the 20-minute FTP test →
            </a>
          </div>
        </Card>
      </Show>

      <FtpSuggestionCard />

      <Show when={state.plan} fallback={<NoPlan />}>
        {(plan) => (
          <>
            <Show when={!next()}>
              <Card>
                <div class={styles.stack}>
                  <p class={styles.muted}>
                    Every ride in {getProgram(plan().programId)?.name} is done or skipped. Great
                    work. Pick your next program when you're ready.
                  </p>
                  <Button href={href('/programs')} variant="primary" size="lg" block>
                    Choose next program
                  </Button>
                </div>
              </Card>
            </Show>
            <ThisWeek plan={plan()} />
          </>
        )}
      </Show>

      <FitnessSummaryCard />

      <RecentRides />
    </Page>
  );
}

/** Today's date and FTP, then the next ride as a stage with its wheel. */
function TodayHeader(props: { next: ReturnType<typeof upNext> }) {
  const today = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const program = () => (state.plan ? getProgram(state.plan.programId) : undefined);

  return (
    <div class={styles.header}>
      <div class={styles.dateRow}>
        <span>{today}</span>
        <Show when={state.settings.ftp}>
          {(ftp) => (
            <a class={styles.ftp} href={href('/you')}>
              FTP {ftp()} W
            </a>
          )}
        </Show>
      </div>
      <Show
        when={props.next}
        fallback={
          <h1 class={styles.headline}>{state.plan ? 'Program complete' : 'Ready to ride?'}</h1>
        }
      >
        {(n) => {
          const detail = () => href(rideHref(n().ride.id, n().week, n().index));
          return (
            <>
              <div class={styles.stageRow}>
                <p class={styles.bib}>Stage {n().stage}</p>
                <p class={styles.stageMeta}>
                  of {state.plan ? planCounts(state.plan).total : 0} · {program()?.name}
                  <br />
                  Week {n().week}, ride {n().index + 1} of {n().inWeek}
                </p>
              </div>
              <h1 class={styles.headline}>
                <a href={detail()}>{n().ride.name}</a>
              </h1>
              <a class={styles.wheelLink} href={detail()} aria-label="Ride details">
                <RideWheel segments={n().ride.segments}>
                  <span class={styles.wheelMinutes}>{n().ride.minutes}</span>
                  <span class={styles.wheelMeta}>min · TSS {n().ride.tss}</span>
                </RideWheel>
              </a>
            </>
          );
        }}
      </Show>
    </div>
  );
}

function NoPlan() {
  return (
    <>
      <Card>
        <div class={styles.stack}>
          <h2 class={styles.cardTitle}>Pick a program</h2>
          <p class={styles.muted}>
            Choose a plan that fits where you are, and how many days a week you can ride. Each
            builds in 4-week blocks and tells you exactly what to ride next.
          </p>
          <Button href={href('/programs')} variant="primary" size="lg" block>
            Browse programs
          </Button>
        </div>
      </Card>
      <SectionTitle>Programs</SectionTitle>
      <div class={styles.programList}>
        <For each={PROGRAMS}>
          {(program) => (
            <Card href={href(`/programs/${program.id}`)}>
              <div class={styles.programRow}>
                <div>
                  <h3 class={styles.programName}>{program.name}</h3>
                  <p class={styles.muted}>{program.tagline}</p>
                </div>
                <span class={styles.weeks}>{program.weeks} wk</span>
              </div>
            </Card>
          )}
        </For>
      </div>
      <Button href={href('/library')} variant="ghost" block>
        Or just pick a ride
      </Button>
    </>
  );
}

const WHEEL_NOTE: Partial<Record<PlannedStatus, string>> = {
  done: 'Done ✓',
  partial: 'Part done',
  skipped: 'Skipped',
  next: 'Next',
};

/** Each ride of the current week as its own small wheel. */
function ThisWeek(props: { plan: ActivePlan }) {
  const week = () => props.plan.weeks[currentWeek(props.plan) - 1];
  const counts = () => planCounts(props.plan);

  return (
    <Show when={week()}>
      {(w) => (
        <>
          <SectionTitle
            action={
              <a class={styles.planLink} href={href('/plan')}>
                {counts().done} of {counts().total} done ›
              </a>
            }
          >
            Week {w().number} · {WEEK_KIND_LABEL[w().kind]}
          </SectionTitle>
          <ul class={styles.wheels}>
            <For each={w().rides}>
              {(planned, index) => (
                <Show when={getRide(planned.rideId)}>
                  {(ride) => (
                    <WeekWheel
                      ride={ride()}
                      href={href(rideHref(ride().id, w().number, index()))}
                      status={plannedStatus(props.plan, w().number, index())}
                    />
                  )}
                </Show>
              )}
            </For>
          </ul>
          <p class={styles.muted}>{plannedTss(w())} TSS planned this week.</p>
        </>
      )}
    </Show>
  );
}

function WeekWheel(props: { ride: Ride; href: string; status: PlannedStatus }) {
  const note = () => WHEEL_NOTE[props.status] ?? `${props.ride.minutes} min`;
  const finished = () => props.status !== 'todo' && props.status !== 'next';
  return (
    <li>
      <a
        class={cx(
          styles.weekRide,
          finished() && styles.finished,
          props.status === 'next' && styles.nextRide,
        )}
        href={props.href}
      >
        <RideWheel segments={props.ride.segments} variant="mini" class={styles.mini} label="" />
        <span class={styles.note}>{note()}</span>
        <span class={styles.rideName}>{props.ride.name}</span>
      </a>
    </li>
  );
}

function RecentRides() {
  const recent = () => [...state.history].reverse().slice(0, 3);
  return (
    <Show when={recent().length > 0}>
      <SectionTitle action={<a href={href('/you')}>All</a>}>Recent</SectionTitle>
      <Card>
        <For each={recent()}>
          {(record) => (
            <Show when={getRide(record.rideId)}>
              {(ride) => (
                <a class={styles.recent} href={href(`/summary/${record.id}`)}>
                  <span class={styles.recentName}>{ride().name}</span>
                  <span class={styles.muted}>
                    {new Date(record.finishedAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}{' '}
                    · {formatClock(record.seconds)} · {record.tss} TSS
                  </span>
                </a>
              )}
            </Show>
          )}
        </For>
      </Card>
    </Show>
  );
}
