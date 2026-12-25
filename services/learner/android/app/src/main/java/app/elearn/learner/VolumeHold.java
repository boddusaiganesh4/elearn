package app.elearn.learner;

/**
 * What one press of the volume-up button does. A short press turns the sound up, as always. A hold opens the voice
 * screens, unless something is playing: then the sound climbs, as always. No Android classes, so a test can run it here.
 */
final class VolumeHold {
    /** SYSTEM: the phone handles the key. ASK: keep the key and ask the app. LOUDER: turn the sound up one step. */
    enum Act { SYSTEM, KEEP, ASK, LOUDER, OPEN }

    private enum State { IDLE, SYSTEM, WAITING, LOUDER, OPENED }

    private State state = State.IDLE;
    /** The app has said that nothing is playing. */
    private boolean free;
    private int press;

    /** Which press this is, so that a late answer or timer of an earlier one is ignored. */
    int press() {
        return press;
    }

    /** `soundOn`: the phone is playing something now. It is looked at only when the button goes down. */
    Act down(int repeat, boolean soundOn) {
        if (repeat == 0) {
            press++;
            free = false;
            state = soundOn ? State.SYSTEM : State.WAITING;
            return soundOn ? Act.SYSTEM : Act.ASK;
        }
        if (state == State.SYSTEM || state == State.IDLE) return Act.SYSTEM;
        return state == State.LOUDER ? Act.LOUDER : Act.KEEP;
    }

    /** The app's answer. It may say "not free" in a silent gap of a lesson: then this press is an ordinary one. */
    Act answer(int of, boolean appFree) {
        if (of != press || state != State.WAITING) return Act.KEEP;
        if (appFree) {
            free = true;
            return Act.KEEP;
        }
        state = State.LOUDER;
        return Act.LOUDER;
    }

    /** The button has been down long enough. With no answer yet, the press stays an ordinary one. */
    Act held(int of) {
        if (of != press || state != State.WAITING) return Act.KEEP;
        state = free ? State.OPENED : State.LOUDER;
        return free ? Act.OPEN : Act.LOUDER;
    }

    Act up() {
        State was = state;
        state = State.IDLE;
        if (was == State.SYSTEM || was == State.IDLE) return Act.SYSTEM;
        // Let go before anything happened: a short press.
        return was == State.WAITING ? Act.LOUDER : Act.KEEP;
    }

    /** Another button joined in, or the app is no longer in front. */
    void cancel() {
        press++;
        state = State.IDLE;
    }
}
