(function (global) {
  "use strict";

  const GAME_META = {
    snake: {
      title: "Snake",
      hints: {
        easy: "Slow speed with wrap-around walls (crossing an edge wraps to the opposite side).",
        medium: "Moderate speed with solid arena walls — hitting any wall ends the run.",
        hard: "Fast speed, solid walls, and randomly placed static obstacles outside your starting path."
      }
    },
    ludo: {
      title: "Ludo",
      hints: {
        easy: "Easy AI picks random legal token moves.",
        medium: "Medium AI prioritizes exiting base on a 6 and capturing nearby opponents.",
        hard: "Hard AI avoids danger zones, hugs safe star squares, hunts leading rivals, and races home."
      }
    },
    tictactoe: {
      title: "Cross & Circle",
      hints: {
        easy: "Easy AI selects random open cells.",
        medium: "Medium AI takes winning moves and blocks obvious threats, with occasional slips.",
        hard: "Hard AI uses the unbeatable Minimax algorithm."
      }
    }
  };

  const MODAL_ICONS = {
    win:
      '<svg viewBox="0 0 48 48" width="36" height="36">' +
      '<path fill="#fbbf24" d="M14 8h20v8c0 5.5-4.5 10-10 10s-10-4.5-10-10V8z"/>' +
      '<path fill="none" stroke="#fbbf24" stroke-width="3" d="M14 11H9c0 5 2 8 5 9M34 11h5c0 5-2 8-5 9"/>' +
      '<path fill="#fbbf24" d="M21 26h6v7h-6zM16 33h16v4H16z"/>' +
      "</svg>",
    lose:
      '<svg viewBox="0 0 48 48" width="36" height="36">' +
      '<circle cx="24" cy="24" r="18" fill="none" stroke="#f87171" stroke-width="3.5"/>' +
      '<path d="M17 17l14 14M31 17L17 31" stroke="#f87171" stroke-width="3.5" stroke-linecap="round"/>' +
      "</svg>",
    draw:
      '<svg viewBox="0 0 48 48" width="36" height="36">' +
      '<circle cx="24" cy="24" r="18" fill="none" stroke="#38bdf8" stroke-width="3.5"/>' +
      '<path d="M16 20h16M16 28h16" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"/>' +
      "</svg>"
  };

  const SOUND_ON_SVG =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/>' +
    '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>' +
    '<path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>' +
    "</svg>";

  const SOUND_OFF_SVG =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/>' +
    '<line x1="23" y1="9" x2="17" y2="15"/>' +
    '<line x1="17" y1="9" x2="23" y2="15"/>' +
    "</svg>";

  document.addEventListener("DOMContentLoaded", function () {
    const config = {
      game: "snake",
      difficulty: "medium",
      // Snake
      snakeStart: "center",
      snakeDir: "right",
      // Ludo
      ludoColor: "red",
      ludoOpponents: 3,
      ludoFirst: "player",
      // Cross and Circle
      tttSymbol: "X",
      tttFirst: "player"
    };

    const engines = {
      snake: global.SnakeGame,
      ludo: global.LudoGame,
      tictactoe: global.TicTacToeGame
    };

    let activeEngine = null;

    const els = {
      menuView: document.getElementById("menu-view"),
      gameView: document.getElementById("game-view"),
      setupBadge: document.getElementById("setup-game-badge"),
      setupMetaNote: document.getElementById("setup-high-preview"),
      diffHint: document.getElementById("difficulty-hint"),
      optSnake: document.getElementById("options-snake"),
      optLudo: document.getElementById("options-ludo"),
      optTtt: document.getElementById("options-tictactoe"),
      startBtn: document.getElementById("btn-start-game"),
      activeTitle: document.getElementById("active-game-title"),
      activeDiff: document.getElementById("active-difficulty-badge"),
      statusBanner: document.getElementById("status-banner"),
      statusText: document.getElementById("status-text"),
      stageSnake: document.getElementById("stage-snake"),
      stageLudo: document.getElementById("stage-ludo"),
      stageTtt: document.getElementById("stage-tictactoe"),
      btnRestart: document.getElementById("btn-restart"),
      btnChangeSettings: document.getElementById("btn-change-settings"),
      btnBackMenu: document.getElementById("btn-back-menu"),
      menuSoundBtn: document.getElementById("menu-sound-btn"),
      gameSoundBtn: document.getElementById("game-sound-btn"),
      modal: document.getElementById("result-modal"),
      modalIcon: document.getElementById("modal-icon"),
      modalTitle: document.getElementById("modal-title"),
      modalSubtitle: document.getElementById("modal-subtitle"),
      modalStats: document.getElementById("modal-stats"),
      btnPlayAgain: document.getElementById("btn-play-again"),
      btnSwitchGame: document.getElementById("btn-switch-game"),
      btnModalSettings: document.getElementById("btn-modal-settings"),
      btnModalInspect: document.getElementById("btn-modal-inspect")
    };

    function syncSoundButtons() {
      const on = global.ArcadeAudio.isEnabled();
      [els.menuSoundBtn, els.gameSoundBtn].forEach(function (btn) {
        btn.setAttribute("aria-pressed", String(on));
        const iconSpan = btn.querySelector(".sound-icon");
        if (iconSpan) iconSpan.innerHTML = on ? SOUND_ON_SVG : SOUND_OFF_SVG;
        const lbl = btn.querySelector(".sound-label");
        if (lbl) lbl.textContent = on ? "Sound: On" : "Sound: Off";
      });
    }

    function updateSetupView() {
      const meta = GAME_META[config.game];
      els.setupBadge.textContent = meta.title;
      els.diffHint.textContent = meta.hints[config.difficulty];

      els.optSnake.classList.toggle("is-hidden", config.game !== "snake");
      els.optLudo.classList.toggle("is-hidden", config.game !== "ludo");
      els.optTtt.classList.toggle("is-hidden", config.game !== "tictactoe");

      if (config.game === "snake") {
        els.setupMetaNote.textContent = "Session High: " + global.SnakeGame.getSessionHighScore();
      } else if (config.game === "ludo") {
        els.setupMetaNote.textContent = (Number(config.ludoOpponents) + 1) + " Players · 4 Tokens Each";
      } else {
        els.setupMetaNote.textContent = "3×3 Grid · Classic Rules";
      }
    }

    function bindRadioGroup(containerId, activeClass, dataAttr, onChange) {
      const container = document.getElementById(containerId);
      if (!container) return;
      const buttons = container.querySelectorAll("button");
      buttons.forEach(function (btn) {
        btn.addEventListener("click", function () {
          global.ArcadeAudio.click();
          buttons.forEach(function (b) {
            b.classList.remove(activeClass);
            if (b.hasAttribute("aria-checked")) b.setAttribute("aria-checked", "false");
          });
          btn.classList.add(activeClass);
          if (btn.hasAttribute("aria-checked")) btn.setAttribute("aria-checked", "true");
          onChange(btn.dataset[dataAttr]);
          updateSetupView();
        });
      });
    }

    // Game Selection Cards
    const gameCards = document.querySelectorAll(".game-card");
    gameCards.forEach(function (card) {
      card.addEventListener("click", function () {
        global.ArcadeAudio.click();
        gameCards.forEach(function (c) {
          c.classList.remove("is-selected");
          c.setAttribute("aria-checked", "false");
        });
        card.classList.add("is-selected");
        card.setAttribute("aria-checked", "true");
        config.game = card.dataset.game;
        updateSetupView();
      });
    });

    // Difficulty & Per-Game Setup Groups
    bindRadioGroup("difficulty-group", "is-active", "difficulty", function (val) {
      config.difficulty = val;
    });
    bindRadioGroup("snake-start-group", "is-active", "value", function (val) {
      config.snakeStart = val;
    });
    bindRadioGroup("snake-dir-group", "is-active", "value", function (val) {
      config.snakeDir = val;
    });
    bindRadioGroup("ludo-color-group", "is-active", "value", function (val) {
      config.ludoColor = val;
    });
    bindRadioGroup("ludo-opponents-group", "is-active", "value", function (val) {
      config.ludoOpponents = Number(val);
    });
    bindRadioGroup("ludo-first-group", "is-active", "value", function (val) {
      config.ludoFirst = val;
    });
    bindRadioGroup("ttt-symbol-group", "is-active", "value", function (val) {
      config.tttSymbol = val;
    });
    bindRadioGroup("ttt-first-group", "is-active", "value", function (val) {
      config.tttFirst = val;
    });

    // Host API passed to each game module
    const hostApi = {
      setStatus: function (text, tone) {
        els.statusText.textContent = text;
        els.statusBanner.classList.remove("tone-success", "tone-warning", "tone-danger");
        if (tone === "success") els.statusBanner.classList.add("tone-success");
        else if (tone === "warning") els.statusBanner.classList.add("tone-warning");
        else if (tone === "danger") els.statusBanner.classList.add("tone-danger");
      },
      showResult: function (payload) {
        els.modalIcon.innerHTML = MODAL_ICONS[payload.outcome] || MODAL_ICONS.win;
        els.modalTitle.textContent = payload.title;
        els.modalSubtitle.textContent = payload.subtitle;
        els.modalStats.innerHTML = "";
        (payload.stats || []).forEach(function (st) {
          const item = document.createElement("div");
          item.className = "modal-stat-item";
          item.innerHTML =
            '<span class="modal-stat-label">' + st.label + "</span>" +
            '<strong class="modal-stat-val">' + st.value + "</strong>";
          els.modalStats.appendChild(item);
        });
        els.modal.classList.remove("is-hidden");
      }
    };

    function hideModal() {
      els.modal.classList.add("is-hidden");
    }

    function stopActiveGame() {
      if (activeEngine && typeof activeEngine.destroy === "function") {
        activeEngine.destroy();
      }
      activeEngine = null;
    }

    function returnToMenu(scrollToSetup) {
      global.ArcadeAudio.click();
      hideModal();
      stopActiveGame();
      document.body.setAttribute("data-theme", "menu");
      els.gameView.classList.add("is-hidden");
      els.menuView.classList.remove("is-hidden");
      updateSetupView();
      if (scrollToSetup) {
        document.getElementById("setup-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }

    function launchSelectedGame() {
      global.ArcadeAudio.click();
      hideModal();
      stopActiveGame();

      const gameKey = config.game;
      const meta = GAME_META[gameKey];

      document.body.setAttribute("data-theme", gameKey);
      els.menuView.classList.add("is-hidden");
      els.gameView.classList.remove("is-hidden");

      els.activeTitle.textContent = meta.title;
      els.activeDiff.textContent = config.difficulty;

      els.stageSnake.classList.toggle("is-hidden", gameKey !== "snake");
      els.stageLudo.classList.toggle("is-hidden", gameKey !== "ludo");
      els.stageTtt.classList.toggle("is-hidden", gameKey !== "tictactoe");

      activeEngine = engines[gameKey];
      activeEngine.start(Object.assign({}, config), hostApi);
    }

    // Menu Launch
    els.startBtn.addEventListener("click", launchSelectedGame);

    // Persistent In-Game Controls
    els.btnRestart.addEventListener("click", function () {
      global.ArcadeAudio.click();
      hideModal();
      if (activeEngine) {
        activeEngine.restart();
      }
    });

    els.btnChangeSettings.addEventListener("click", function () {
      returnToMenu(true);
    });

    els.btnBackMenu.addEventListener("click", function () {
      returnToMenu(false);
    });

    // Sound Toggles
    [els.menuSoundBtn, els.gameSoundBtn].forEach(function (btn) {
      btn.addEventListener("click", function () {
        global.ArcadeAudio.toggle();
        syncSoundButtons();
      });
    });

    // Victory / Game Over Modal Buttons
    els.btnPlayAgain.addEventListener("click", function () {
      global.ArcadeAudio.click();
      hideModal();
      if (activeEngine) {
        activeEngine.restart();
      }
    });

    els.btnSwitchGame.addEventListener("click", function () {
      returnToMenu(false);
    });

    els.btnModalSettings.addEventListener("click", function () {
      returnToMenu(true);
    });

    els.btnModalInspect.addEventListener("click", function () {
      global.ArcadeAudio.click();
      hideModal();
    });

    syncSoundButtons();
    updateSetupView();
  });
})(window);
