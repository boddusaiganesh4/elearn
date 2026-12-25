package app.elearn.learner;

import static org.junit.Assert.assertEquals;

import app.elearn.learner.VolumeHold.Act;
import org.junit.Test;

public class VolumeHoldTest {
    private final VolumeHold hold = new VolumeHold();

    @Test
    public void shortPressTurnsTheSoundUp() {
        assertEquals(Act.ASK, hold.down(0, false));
        assertEquals(Act.KEEP, hold.answer(hold.press(), true));
        assertEquals(Act.LOUDER, hold.up());
    }

    @Test
    public void holdWithNothingPlayingOpensVoiceOnce() {
        hold.down(0, false);
        int press = hold.press();
        hold.answer(press, true);
        assertEquals(Act.KEEP, hold.down(1, false));
        assertEquals(Act.OPEN, hold.held(press));
        assertEquals(Act.KEEP, hold.down(2, false));
        assertEquals(Act.KEEP, hold.held(press));
        assertEquals(Act.KEEP, hold.up());
    }

    @Test
    public void whilePlayingThePhoneHandlesTheButton() {
        assertEquals(Act.SYSTEM, hold.down(0, true));
        assertEquals(Act.SYSTEM, hold.down(1, false));
        assertEquals(Act.KEEP, hold.held(hold.press()));
        assertEquals(Act.SYSTEM, hold.up());
    }

    @Test
    public void inASilentGapOfALessonTheSoundClimbs() {
        hold.down(0, false);
        int press = hold.press();
        assertEquals(Act.LOUDER, hold.answer(press, false));
        assertEquals(Act.LOUDER, hold.down(1, false));
        assertEquals(Act.KEEP, hold.held(press));
        assertEquals(Act.KEEP, hold.up());
    }

    @Test
    public void withNoAnswerFromTheAppTheSoundStillChanges() {
        hold.down(0, false);
        assertEquals(Act.LOUDER, hold.held(hold.press()));
        assertEquals(Act.LOUDER, hold.down(1, false));
    }

    @Test
    public void anotherButtonCallsItOff() {
        hold.down(0, false);
        int press = hold.press();
        hold.answer(press, true);
        hold.cancel();
        assertEquals(Act.KEEP, hold.held(press));
        assertEquals(Act.SYSTEM, hold.up());
    }

    @Test
    public void aLateAnswerOfAnEarlierPressIsIgnored() {
        hold.down(0, false);
        int first = hold.press();
        hold.up();
        hold.down(0, false);
        assertEquals(Act.KEEP, hold.answer(first, false));
        assertEquals(Act.KEEP, hold.held(first));
        assertEquals(Act.LOUDER, hold.up());
    }
}
