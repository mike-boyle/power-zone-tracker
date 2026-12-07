import { Show } from 'solid-js';
import {
  DEFAULT_TIMER_LAYOUT,
  isDefaultTimerLayout,
  type RideTimeDisplay,
  type TimerEmphasis,
  type TimerLayout,
} from '../domain/timerLayout';
import { setSetting, state } from '../state/store';
import { floatingTimerSupported } from '../state/floatingTimer';
import { cx } from '../lib/cx';
import { Page } from '../ui/Page';
import { Card, SectionTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { SegmentedControl, Toggle } from '../ui/Controls';
import { FloatingTimerPreview } from '../components/FloatingTimerPreview';
import styles from './FloatingTimerPage.module.css';

const EMPHASIS_OPTIONS: { value: TimerEmphasis; label: string }[] = [
  { value: 'countdown', label: 'Countdown' },
  { value: 'watts', label: 'Watts' },
];

const RIDE_TIME_OPTIONS: { value: RideTimeDisplay; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'left', label: 'Time left' },
  { value: 'elapsed', label: 'Elapsed' },
];

/** Choose what the floating timer shows, with the result drawn above the controls. */
export function FloatingTimerPage() {
  const layout = () => state.settings.floatingTimer;
  const change = (patch: Partial<TimerLayout>) =>
    setSetting('floatingTimer', { ...layout(), ...patch });

  return (
    <Page
      title="Floating timer"
      subtitle="Choose what the picture-in-picture window shows while you ride."
      back="/you"
    >
      <Show when={!floatingTimerSupported()}>
        <p class={styles.note}>
          This browser can't float the timer over other apps. It needs picture-in-picture, as in
          Chrome on Android.
        </p>
      </Show>

      <div class={cx(styles.dock, state.activeRide && styles.dockUnderBanner)}>
        <FloatingTimerPreview layout={layout()} ftp={state.settings.ftp} class={styles.preview} />
      </div>
      <p class={styles.muted}>
        An example with these choices. The zone, its watts and the interval countdown are always
        there.
      </p>

      <SectionTitle>Biggest number</SectionTitle>
      <Card>
        <div class={styles.rows}>
          <SegmentedControl
            label="Biggest number"
            options={EMPHASIS_OPTIONS}
            value={layout().emphasis}
            onChange={(emphasis) => change({ emphasis })}
          />
          <p class={styles.muted}>
            <Show
              when={state.settings.ftp !== null}
              fallback="Watts need your FTP. Until you set it, the countdown stays the big one."
            >
              The other one sits with the zone at the top.
            </Show>
          </p>
        </div>
      </Card>

      <SectionTitle>This interval</SectionTitle>
      <Card>
        <div class={styles.rows}>
          <Toggle
            label="Progress bar"
            description="How far through the interval you are."
            checked={layout().intervalBar}
            onChange={(intervalBar) => change({ intervalBar })}
          />
          <Toggle
            label="What's next"
            description="The next zone, how long and its watts, or a cue like “Spin-up”."
            checked={layout().next}
            onChange={(next) => change({ next })}
          />
          <Toggle
            label="Heart rate"
            description="Only while a strap is connected."
            checked={layout().heartRate}
            onChange={(heartRate) => change({ heartRate })}
          />
        </div>
      </Card>

      <SectionTitle>Whole ride</SectionTitle>
      <Card>
        <div class={styles.rows}>
          <div class={styles.choice}>
            <span class={styles.choiceLabel}>Ride time</span>
            <SegmentedControl
              label="Ride time"
              options={RIDE_TIME_OPTIONS}
              value={layout().rideTime}
              onChange={(rideTime) => change({ rideTime })}
            />
          </div>
          <Toggle
            label="Ride wheel"
            description="The whole ride and where you are on it, with the ride time inside. Off gives the big number the full width."
            checked={layout().rideBar}
            onChange={(rideBar) => change({ rideBar })}
          />
        </div>
      </Card>

      <Button
        variant="ghost"
        block
        disabled={isDefaultTimerLayout(layout())}
        onClick={() => setSetting('floatingTimer', { ...DEFAULT_TIMER_LAYOUT })}
      >
        Reset to the standard layout
      </Button>
    </Page>
  );
}
