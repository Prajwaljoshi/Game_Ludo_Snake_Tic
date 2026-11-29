(function (global) {
  "use strict";

  /**
   * Zero-dependency synthesized sound effects using Web Audio API.
   * Gracefully degrades if AudioContext is unavailable or blocked.
   */
  const ArcadeAudio = (function () {
    let ctx = null;
    let enabled = true;

    function getContext() {
      if (!enabled) return null;
      if (!ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          ctx = new AudioCtx();
        } catch (err) {
          return null;
        }
      }
      if (ctx.state === "suspended") {
        ctx.resume().catch(function () {});
      }
      return ctx;
    }

    function playTone(freq, duration, type, gainVal, delay) {
      const audio = getContext();
      if (!audio) return;
      try {
        const now = audio.currentTime + (delay || 0);
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = type || "sine";
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainVal || 0.08, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (err) {
        // Ignore transient Web Audio errors
      }
    }

    return {
      isEnabled: function () {
        return enabled;
      },
      setEnabled: function (val) {
        enabled = Boolean(val);
      },
      toggle: function () {
        enabled = !enabled;
        if (enabled) {
          this.click();
        }
        return enabled;
      },
      click: function () {
        playTone(540, 0.06, "triangle", 0.05, 0);
      },
      move: function () {
        playTone(360, 0.065, "sine", 0.055, 0);
      },
      eat: function () {
        playTone(520, 0.08, "triangle", 0.07, 0);
        playTone(760, 0.11, "triangle", 0.07, 0.055);
      },
      dice: function () {
        playTone(260, 0.04, "square", 0.035, 0);
        playTone(340, 0.04, "square", 0.035, 0.05);
        playTone(430, 0.05, "triangle", 0.045, 0.1);
      },
      capture: function () {
        playTone(620, 0.08, "sawtooth", 0.06, 0);
        playTone(880, 0.14, "triangle", 0.08, 0.07);
      },
      win: function () {
        playTone(523.25, 0.14, "triangle", 0.08, 0);
        playTone(659.25, 0.14, "triangle", 0.08, 0.1);
        playTone(783.99, 0.18, "triangle", 0.09, 0.2);
        playTone(1046.5, 0.32, "triangle", 0.09, 0.32);
      },
      lose: function () {
        playTone(340, 0.16, "sawtooth", 0.06, 0);
        playTone(260, 0.18, "sawtooth", 0.06, 0.13);
        playTone(185, 0.32, "sawtooth", 0.06, 0.27);
      },
      draw: function () {
        playTone(440, 0.14, "sine", 0.06, 0);
        playTone(440, 0.18, "sine", 0.06, 0.16);
      }
    };
  })();

  global.ArcadeAudio = ArcadeAudio;
})(window);
