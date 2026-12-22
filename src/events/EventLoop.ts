export type Unsubscribe = () => void;

type AnyEvent = { readonly type: string };
type EventMapConstraint = { [Key in string]: AnyEvent };
type Handler<Event> = (event: Event) => void;
type Observer<EventMap extends EventMapConstraint> = (
  event: EventMap[keyof EventMap],
) => void;

const maxEventsPerDispatch = 10_000;

/**
 * Route events between registered handlers using two FIFO queues.
 * Reactions queued while handling an event always drain completely before
 * the next queued phase event is dispatched.
 */
export class EventLoop<EventMap extends EventMapConstraint> {
  readonly #handlers = new Map<string, Set<Handler<never>>>();
  readonly #observers = new Set<Observer<EventMap>>();
  readonly #reactionQueue: EventMap[keyof EventMap][] = [];
  readonly #phaseQueue: EventMap[keyof EventMap][] = [];
  #draining = false;

  /** Register a handler for one event type and return its unsubscribe function. */
  on<Key extends keyof EventMap & string>(
    type: Key,
    handler: Handler<EventMap[Key]>,
  ): Unsubscribe {
    let set = this.#handlers.get(type);
    if (!set) {
      set = new Set();
      this.#handlers.set(type, set);
    }
    const stored = handler as Handler<never>;
    set.add(stored);
    return () => {
      set.delete(stored);
    };
  }

  /** Register a listener that observes every dispatched event in order. */
  observe(observer: Observer<EventMap>): Unsubscribe {
    this.#observers.add(observer);
    return () => {
      this.#observers.delete(observer);
    };
  }

  /** Queue a reaction event and drain the loop if not already draining. */
  emit<Key extends keyof EventMap & string>(event: EventMap[Key]): void {
    this.#reactionQueue.push(event);
    this.drain();
  }

  /** Queue ordered phase events; each runs only after prior reactions drain. */
  emitPhases(...events: EventMap[keyof EventMap][]): void {
    this.#phaseQueue.push(...events);
    this.drain();
  }

  /** Drop any remaining queued phase events without clearing reactions. */
  clearPhases(): void {
    this.#phaseQueue.length = 0;
  }

  /** Take the next reaction, falling back to the next phase. */
  private nextEvent(): EventMap[keyof EventMap] | undefined {
    return this.#reactionQueue.shift() ?? this.#phaseQueue.shift();
  }

  /** Drain reactions before phases until both queues are empty. */
  private drain(): void {
    if (this.#draining) return;
    this.#draining = true;
    let processed = 0;
    try {
      for (
        let event = this.nextEvent();
        event !== undefined;
        event = this.nextEvent()
      ) {
        processed++;
        if (processed > maxEventsPerDispatch) {
          throw new Error(
            `EventLoop cycle guard tripped after ${maxEventsPerDispatch} events (last: ${event.type})`,
          );
        }
        this.dispatch(event);
      }
    } catch (error) {
      // Pending work belongs to the failed dispatch and may depend on partial state.
      this.#reactionQueue.length = 0;
      this.clearPhases();
      throw error;
    } finally {
      this.#draining = false;
    }
  }

  /** Invoke current subscribers and observers safely even if they unsubscribe mid-dispatch. */
  private dispatch(event: EventMap[keyof EventMap]): void {
    const set = this.#handlers.get(event.type);
    if (set && set.size > 0) {
      for (const handler of Array.from(set)) {
        if (set.has(handler)) (handler as Handler<typeof event>)(event);
      }
    }
    if (this.#observers.size > 0) {
      for (const observer of Array.from(this.#observers)) {
        if (this.#observers.has(observer)) observer(event);
      }
    }
  }
}

/** Combine multiple unsubscribe callbacks into one idempotent cleanup function. */
export function combineUnsubscribes(
  unsubscribes: readonly Unsubscribe[],
): Unsubscribe {
  return () => {
    for (const unsubscribe of unsubscribes) unsubscribe();
  };
}
