(function (global) {
  "use strict";

  const ALL_COLORS = ["red", "green", "yellow", "blue"];
  const COLOR_LABELS = {
    red: "Red",
    green: "Green",
    yellow: "Yellow",
    blue: "Blue"
  };

  // 52-cell clockwise outer track on 15x15 grid [row, col]
  const MAIN_TRACK = [
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    [0, 7], [0, 8],
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14], [8, 14],
    [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    [14, 7], [14, 6],
    [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0], [6, 0]
  ];

  const START_INDICES = {
    red: 0,
    green: 13,
    yellow: 26,
    blue: 39
  };

  const STAR_INDICES = new Set([8, 21, 34, 47]);
  const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

  const HOME_COLUMNS = {
    red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
    green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
    yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
    blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]
  };

  // Yard slot centers in 15x15 coordinate units (matching CSS yard layout)
  const YARD_TOKEN_COORDS = {
    red: [[1.614, 1.614], [1.614, 3.386], [3.386, 1.614], [3.386, 3.386]],
    green: [[1.614, 10.614], [1.614, 12.386], [3.386, 10.614], [3.386, 12.386]],
    yellow: [[10.614, 10.614], [10.614, 12.386], [12.386, 10.614], [12.386, 12.386]],
    blue: [[10.614, 1.614], [10.614, 3.386], [12.386, 1.614], [12.386, 3.386]]
  };

  // Finished token positions inside each player's center home triangle
  const FINISH_COORDS = {
    red: [[6.62, 5.95], [7.38, 5.95], [6.82, 6.32], [7.18, 6.32]],
    green: [[5.95, 6.62], [5.95, 7.38], [6.32, 6.82], [6.32, 7.18]],
    yellow: [[6.62, 8.05], [7.38, 8.05], [6.82, 7.68], [7.18, 7.68]],
    blue: [[8.05, 6.62], [8.05, 7.38], [7.68, 6.82], [7.68, 7.18]]
  };

  const DICE_PIPS = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[28, 28], [50, 50], [72, 72]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]]
  };

  function createStarSvg(color) {
    return (
      '<svg class="ludo-cell-icon" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path fill="' + (color || "#b45309") + '" d="M12 2.4l2.76 5.59 6.17.9-4.46 4.35 1.05 6.14L12 16.48l-5.52 2.9 1.05-6.14L3.07 8.89l6.17-.9L12 2.4z"/>' +
      "</svg>"
    );
  }

  function renderDiceSvg(val) {
    const pips = DICE_PIPS[val] || DICE_PIPS[6];
    let dots = "";
    for (let i = 0; i < pips.length; i++) {
      const cx = pips[i][0];
      const cy = pips[i][1];
      dots += '<circle cx="' + cx + '" cy="' + cy + '" r="9" fill="#1e293b"/>';
    }
    return dots;
  }

  function globalIndexFor(color, progress) {
    if (progress < 0 || progress > 50) return -1;
    return (START_INDICES[color] + progress) % 52;
  }

  function tileCoordFor(color, progress, tokenIdx) {
    if (progress === -1) {
      return YARD_TOKEN_COORDS[color][tokenIdx];
    }
    if (progress >= 0 && progress <= 50) {
      return MAIN_TRACK[globalIndexFor(color, progress)];
    }
    if (progress >= 51 && progress <= 55) {
      return HOME_COLUMNS[color][progress - 51];
    }
    return FINISH_COORDS[color][tokenIdx];
  }

  const LudoGame = (function () {
    let host = null;
    let config = null;

    let players = [];
    let currentTurnIdx = 0;
    let phase = "idle"; // "await_roll" | "rolling" | "await_move" | "animating" | "gameover"
    let diceValue = null;
    let legalMoves = [];
    let turnCount = 0;
    let totalCapturesByHuman = 0;
    let gameToken = 0;
    let pendingTimers = [];
    let boardBuilt = false;
    let tokenElements = {};

    const els = {
      board: document.getElementById("ludo-board"),
      tokensLayer: document.getElementById("ludo-tokens"),
      playersList: document.getElementById("ludo-players-list"),
      rollBtn: document.getElementById("ludo-roll-btn"),
      rollCta: document.getElementById("ludo-roll-cta"),
      diceCube: document.getElementById("ludo-dice-cube"),
      diceSvg: document.getElementById("ludo-dice-svg"),
      diceVal: document.getElementById("ludo-dice-value"),
      actionHint: document.getElementById("ludo-action-hint"),
      logList: document.getElementById("ludo-log")
    };

    function scheduleTimeout(fn, delay) {
      const id = setTimeout(function () {
        pendingTimers = pendingTimers.filter(function (t) { return t !== id; });
        fn();
      }, delay);
      pendingTimers.push(id);
      return id;
    }

    function clearAllTimers() {
      pendingTimers.forEach(function (id) { clearTimeout(id); });
      pendingTimers = [];
    }

    function buildBoardGrid() {
      if (boardBuilt) return;
      boardBuilt = true;
      els.board.innerHTML = "";

      // Map [row, col] -> special cell metadata
      const cellMap = {};
      MAIN_TRACK.forEach(function (coord, idx) {
        const key = coord[0] + "," + coord[1];
        cellMap[key] = { type: "track", trackIdx: idx };
      });

      ALL_COLORS.forEach(function (color) {
        const startCoord = MAIN_TRACK[START_INDICES[color]];
        cellMap[startCoord[0] + "," + startCoord[1]].startColor = color;

        HOME_COLUMNS[color].forEach(function (coord) {
          cellMap[coord[0] + "," + coord[1]] = { type: "home", color: color };
        });
      });

      // Add 4 corner yards
      ALL_COLORS.forEach(function (color) {
        const yard = document.createElement("div");
        yard.className = "ludo-yard yard-" + color;
        const inner = document.createElement("div");
        inner.className = "yard-inner";
        for (let s = 0; s < 4; s++) {
          const slot = document.createElement("div");
          slot.className = "yard-slot";
          inner.appendChild(slot);
        }
        yard.appendChild(inner);
        els.board.appendChild(yard);
      });

      // Add Center 3x3 Home Finish SVG
      const center = document.createElement("div");
      center.className = "ludo-center";
      center.innerHTML =
        '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
        '<polygon points="0,0 50,50 0,100" fill="#ef4444" stroke="#2b2118" stroke-width="1.5"/>' +
        '<polygon points="0,0 100,0 50,50" fill="#22c55e" stroke="#2b2118" stroke-width="1.5"/>' +
        '<polygon points="100,0 100,100 50,50" fill="#eab308" stroke="#2b2118" stroke-width="1.5"/>' +
        '<polygon points="0,100 50,50 100,100" fill="#3b82f6" stroke="#2b2118" stroke-width="1.5"/>' +
        '<circle cx="50" cy="50" r="14" fill="#fffcf6" stroke="#2b2118" stroke-width="1.8"/>' +
        '<path d="M50 40l2.8 5.6 6.2.9-4.5 4.4 1.1 6.1-5.6-2.9-5.6 2.9 1.1-6.1-4.5-4.4 6.2-.9z" fill="#f59e0b"/>' +
        "</svg>";
      els.board.appendChild(center);

      // Add all track & home-column cells placed explicitly via grid-row / grid-column
      for (let r = 0; r < 15; r++) {
        for (let c = 0; c < 15; c++) {
          const info = cellMap[r + "," + c];
          if (!info) continue;

          const cell = document.createElement("div");
          cell.className = "ludo-cell";
          cell.style.gridRow = String(r + 1);
          cell.style.gridColumn = String(c + 1);

          if (info.type === "home") {
            cell.classList.add("home-col-" + info.color);
          } else if (info.startColor) {
            cell.classList.add("start-" + info.startColor);
            cell.innerHTML = createStarSvg(info.startColor === "yellow" ? "#1f1705" : "#ffffff");
          } else if (STAR_INDICES.has(info.trackIdx)) {
            cell.classList.add("safe-star");
            cell.innerHTML = createStarSvg("#d97706");
          }

          els.board.appendChild(cell);
        }
      }
    }

    function createPlayers() {
      const humanColor = ALL_COLORS.includes(config.ludoColor) ? config.ludoColor : "red";
      const oppCount = Math.min(3, Math.max(1, Number(config.ludoOpponents) || 3));
      const humanIdx = ALL_COLORS.indexOf(humanColor);

      let activeColors = [];
      if (oppCount === 1) {
        // Opposite corner in 2-player Ludo for balanced distance
        const oppColor = ALL_COLORS[(humanIdx + 2) % 4];
        activeColors = [humanColor, oppColor];
      } else {
        for (let i = 0; i <= oppCount; i++) {
          activeColors.push(ALL_COLORS[(humanIdx + i) % 4]);
        }
      }

      // Sort clockwise starting from Red -> Green -> Yellow -> Blue
      activeColors.sort(function (a, b) {
        return ALL_COLORS.indexOf(a) - ALL_COLORS.indexOf(b);
      });

      players = activeColors.map(function (color) {
        return {
          color: color,
          name: COLOR_LABELS[color],
          isHuman: color === humanColor,
          tokens: [-1, -1, -1, -1],
          captures: 0
        };
      });

      // Determine starting player
      const humanPlayerIndex = players.findIndex(function (p) { return p.isHuman; });
      const aiIndices = players
        .map(function (p, idx) { return p.isHuman ? -1 : idx; })
        .filter(function (idx) { return idx !== -1; });

      if (config.ludoFirst === "player") {
        currentTurnIdx = humanPlayerIndex;
      } else if (config.ludoFirst === "ai") {
        currentTurnIdx = aiIndices[0];
      } else {
        currentTurnIdx = Math.floor(Math.random() * players.length);
      }
    }

    function getLegalMoves(pIdx, roll) {
      const p = players[pIdx];
      const moves = [];
      for (let t = 0; t < 4; t++) {
        const prog = p.tokens[t];
        if (prog === -1) {
          if (roll === 6) {
            moves.push({ tokenIdx: t, from: -1, to: 0 });
          }
        } else if (prog >= 0 && prog < 56) {
          if (prog + roll <= 56) {
            moves.push({ tokenIdx: t, from: prog, to: prog + roll });
          }
        }
      }
      return moves;
    }

    function getOpponentsAtGlobal(pIdx, globalIdx) {
      if (SAFE_TRACK_INDICES.has(globalIdx)) return [];
      const hits = [];
      for (let i = 0; i < players.length; i++) {
        if (i === pIdx) continue;
        const opp = players[i];
        for (let t = 0; t < 4; t++) {
          if (opp.tokens[t] >= 0 && opp.tokens[t] <= 50) {
            if (globalIndexFor(opp.color, opp.tokens[t]) === globalIdx) {
              hits.push({ playerIdx: i, tokenIdx: t, progress: opp.tokens[t] });
            }
          }
        }
      }
      return hits;
    }

    function computeThreatScore(pIdx, globalIdx) {
      if (globalIdx < 0 || SAFE_TRACK_INDICES.has(globalIdx)) return 0;
      let threat = 0;
      for (let i = 0; i < players.length; i++) {
        if (i === pIdx) continue;
        const opp = players[i];
        for (let t = 0; t < 4; t++) {
          const oppProg = opp.tokens[t];
          if (oppProg >= 0 && oppProg <= 50) {
            const oppGlobal = globalIndexFor(opp.color, oppProg);
            const dist = (globalIdx - oppGlobal + 52) % 52;
            if (dist >= 1 && dist <= 6 && oppProg + dist <= 50) {
              threat += dist <= 3 ? 1.25 : 1.0;
            }
          }
        }
      }
      return threat;
    }

    function chooseAiMove(pIdx, moves, roll) {
      const diff = config.difficulty;
      if (diff === "easy") {
        return moves[Math.floor(Math.random() * moves.length)];
      }

      const player = players[pIdx];
      const activeOnBoard = player.tokens.filter(function (pr) { return pr >= 0 && pr < 56; }).length;

      let bestMove = moves[0];
      let bestScore = -Infinity;

      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        let score = Math.random() * 2; // small tie-break jitter

        const fromGlobal = globalIndexFor(player.color, m.from);
        const toGlobal = globalIndexFor(player.color, m.to);
        const captures = m.to <= 50 ? getOpponentsAtGlobal(pIdx, toGlobal) : [];

        if (diff === "medium") {
          if (captures.length > 0) score += 130;
          if (m.from === -1) score += 95;
          if (m.to === 56) score += 90;
          if (m.from <= 50 && m.to >= 51) score += 65;
          score += m.to * 0.45;
        } else {
          // Hard Strategic AI
          if (captures.length > 0) {
            let leadBonus = 0;
            captures.forEach(function (c) {
              leadBonus += c.progress * 2.6;
            });
            score += 155 + leadBonus;
          }

          if (m.to === 56) {
            score += 145;
          } else if (m.from <= 50 && m.to >= 51) {
            score += 110;
          }

          if (m.from === -1) {
            score += activeOnBoard < 2 ? 92 : 48;
          }

          const threatBefore = m.from >= 0 && m.from <= 50 ? computeThreatScore(pIdx, fromGlobal) : 0;
          const threatAfter = m.to >= 0 && m.to <= 50 ? computeThreatScore(pIdx, toGlobal) : 0;

          if (threatBefore > 0) {
            score += threatBefore * 52;
          }
          if (threatAfter > 0) {
            score -= threatAfter * 64;
          }

          if (m.to >= 0 && m.to <= 50 && SAFE_TRACK_INDICES.has(toGlobal)) {
            score += 46;
          }
          if (m.from >= 0 && m.from <= 50 && SAFE_TRACK_INDICES.has(fromGlobal) && threatAfter > 0) {
            score -= 22;
          }

          // Racing home priority
          if (m.to >= 51) {
            score += m.to * 0.9;
          } else if (m.from >= 0) {
            score += m.to * 0.5;
          }

          if (roll === 6 && captures.length > 0) {
            score += 20;
          }
        }

        if (score > bestScore) {
          bestScore = score;
          bestMove = m;
        }
      }

      return bestMove;
    }

    function addLog(text, color) {
      const li = document.createElement("li");
      if (color) li.classList.add("log-" + color);
      li.textContent = text;
      els.logList.prepend(li);
      while (els.logList.children.length > 24) {
        els.logList.removeChild(els.logList.lastChild);
      }
    }

    function renderPlayersSidebar() {
      els.playersList.innerHTML = "";
      players.forEach(function (p, idx) {
        const card = document.createElement("div");
        card.className = "ludo-player-card" + (idx === currentTurnIdx && phase !== "gameover" ? " is-active-turn" : "");

        const finishedCount = p.tokens.filter(function (pr) { return pr === 56; }).length;
        let pipsHtml = "";
        for (let t = 0; t < 4; t++) {
          pipsHtml += '<span class="ludo-pip' + (t < finishedCount ? " is-home" : "") + '"></span>';
        }

        card.innerHTML =
          '<div class="ludo-player-head">' +
            '<span class="ludo-player-name">' +
              '<span class="swatch swatch-' + p.color + '"></span>' +
              p.name +
            "</span>" +
            '<span class="ludo-role-badge' + (p.isHuman ? " is-human" : "") + '">' +
              (p.isHuman ? "You" : "AI") +
            "</span>" +
          "</div>" +
          '<div class="ludo-pips-row">' +
            "<span>Home " + finishedCount + "/4</span>" +
            '<div class="ludo-pips">' + pipsHtml + "</div>" +
          "</div>";

        els.playersList.appendChild(card);
      });
    }

    function initTokenElements() {
      els.tokensLayer.innerHTML = "";
      tokenElements = {};
      players.forEach(function (p, pIdx) {
        for (let tIdx = 0; tIdx < 4; tIdx++) {
          const tokenBtn = document.createElement("button");
          tokenBtn.type = "button";
          tokenBtn.className = "ludo-token color-" + p.color;
          tokenBtn.dataset.player = String(pIdx);
          tokenBtn.dataset.token = String(tIdx);
          const initCoord = tileCoordFor(p.color, p.tokens[tIdx], tIdx);
          tokenBtn.style.left = ((initCoord[1] + 0.5) / 15) * 100 + "%";
          tokenBtn.style.top = ((initCoord[0] + 0.5) / 15) * 100 + "%";
          tokenBtn.addEventListener("click", function () {
            if (pIdx !== currentTurnIdx) return;
            onHumanSelectToken(tIdx);
          });
          els.tokensLayer.appendChild(tokenBtn);
          tokenElements[pIdx + "-" + tIdx] = tokenBtn;
        }
      });
    }

    function renderTokens() {
      const selectableSet = new Set();
      const activePlayer = players[currentTurnIdx];
      if (phase === "await_move" && activePlayer && activePlayer.isHuman) {
        legalMoves.forEach(function (m) {
          selectableSet.add(currentTurnIdx + "-" + m.tokenIdx);
        });
      }

      // Group tokens sharing non-yard, non-finished positions for clean stacking offsets
      const cellGroups = {};
      players.forEach(function (p, pIdx) {
        p.tokens.forEach(function (prog, tIdx) {
          if (prog >= 0 && prog <= 55) {
            const coord = tileCoordFor(p.color, prog, tIdx);
            const key = coord[0] + "," + coord[1];
            if (!cellGroups[key]) cellGroups[key] = [];
            cellGroups[key].push({ pIdx: pIdx, tIdx: tIdx });
          }
        });
      });

      players.forEach(function (p, pIdx) {
        p.tokens.forEach(function (prog, tIdx) {
          const tokenKey = pIdx + "-" + tIdx;
          const tokenBtn = tokenElements[tokenKey];
          if (!tokenBtn) return;

          const coord = tileCoordFor(p.color, prog, tIdx);
          let row = coord[0];
          let col = coord[1];
          let isMini = false;

          if (prog >= 0 && prog <= 55) {
            const group = cellGroups[row + "," + col];
            if (group && group.length > 1) {
              isMini = true;
              const slotIdx = group.findIndex(function (item) {
                return item.pIdx === pIdx && item.tIdx === tIdx;
              });
              const angle = (slotIdx / group.length) * Math.PI * 2;
              const radius = group.length === 2 ? 0.18 : 0.22;
              row += Math.sin(angle) * radius;
              col += Math.cos(angle) * radius;
            }
          }

          tokenBtn.classList.toggle("is-mini", isMini);
          tokenBtn.classList.toggle("is-finished", prog === 56);

          const isSelectable = selectableSet.has(tokenKey);
          tokenBtn.classList.toggle("is-selectable", isSelectable);

          if (isSelectable) {
            tokenBtn.title = "Click to move " + p.name + " token";
            tokenBtn.setAttribute("aria-label", "Move " + p.name + " token " + (tIdx + 1));
            tokenBtn.tabIndex = 0;
            tokenBtn.removeAttribute("aria-hidden");
          } else {
            tokenBtn.removeAttribute("title");
            tokenBtn.removeAttribute("aria-label");
            tokenBtn.tabIndex = -1;
            tokenBtn.setAttribute("aria-hidden", "true");
          }

          const leftPct = ((col + 0.5) / 15) * 100;
          const topPct = ((row + 0.5) / 15) * 100;
          tokenBtn.style.left = leftPct + "%";
          tokenBtn.style.top = topPct + "%";
          tokenBtn.style.zIndex = isSelectable ? "25" : String(10 + pIdx);
        });
      });
    }

    function updateDiceUi(isRolling) {
      const activePlayer = players[currentTurnIdx];
      const canHumanRoll = phase === "await_roll" && activePlayer && activePlayer.isHuman;

      els.diceCube.classList.toggle("is-rolling", Boolean(isRolling));
      els.rollBtn.disabled = !canHumanRoll;
      els.rollCta.disabled = !canHumanRoll;

      const shownVal = diceValue || 6;
      els.diceSvg.innerHTML = renderDiceSvg(shownVal);
      els.diceVal.textContent = diceValue ? String(diceValue) : "—";

      if (phase === "gameover") {
        els.actionHint.textContent = "Match finished";
      } else if (isRolling) {
        els.actionHint.textContent = activePlayer.name + " is rolling...";
      } else if (phase === "await_roll") {
        els.actionHint.textContent = activePlayer.isHuman
          ? "Click Roll Dice or press Space"
          : activePlayer.name + " (AI) preparing roll...";
      } else if (phase === "await_move") {
        els.actionHint.textContent = activePlayer.isHuman
          ? "Choose a highlighted token to move " + diceValue
          : activePlayer.name + " (AI) choosing move...";
      } else {
        els.actionHint.textContent = "Moving token...";
      }
    }

    function updateStatusBanner() {
      if (phase === "gameover") return;
      const p = players[currentTurnIdx];
      if (phase === "await_roll") {
        host.setStatus(
          p.name + "'s Turn (" + (p.isHuman ? "You" : "AI") + ") — Roll the Dice!",
          p.isHuman ? "default" : "warning"
        );
      } else if (phase === "await_move") {
        host.setStatus(
          p.name + " rolled a " + diceValue + " — " + (p.isHuman ? "Select a highlighted token" : "AI moving..."),
          p.isHuman ? "success" : "warning"
        );
      }
    }

    function advanceToNextPlayer() {
      currentTurnIdx = (currentTurnIdx + 1) % players.length;
      diceValue = null;
      legalMoves = [];
      beginTurn();
    }

    function beginTurn() {
      if (phase === "gameover") return;
      phase = "await_roll";
      renderPlayersSidebar();
      renderTokens();
      updateDiceUi(false);
      updateStatusBanner();

      const p = players[currentTurnIdx];
      if (!p.isHuman) {
        const tokenSnap = gameToken;
        scheduleTimeout(function () {
          if (gameToken !== tokenSnap || phase !== "await_roll") return;
          triggerRoll();
        }, 550);
      }
    }

    function triggerRoll() {
      if (phase !== "await_roll") return;
      const tokenSnap = gameToken;
      phase = "rolling";
      global.ArcadeAudio.dice();
      updateDiceUi(true);

      let ticks = 0;
      const rollTick = function () {
        if (gameToken !== tokenSnap) return;
        ticks += 1;
        diceValue = 1 + Math.floor(Math.random() * 6);
        els.diceSvg.innerHTML = renderDiceSvg(diceValue);
        els.diceVal.textContent = String(diceValue);

        if (ticks < 6) {
          scheduleTimeout(rollTick, 65);
        } else {
          finalizeRoll();
        }
      };
      scheduleTimeout(rollTick, 65);
    }

    function finalizeRoll() {
      const p = players[currentTurnIdx];
      turnCount += 1;
      legalMoves = getLegalMoves(currentTurnIdx, diceValue);

      if (legalMoves.length === 0) {
        phase = "animating";
        updateDiceUi(false);
        addLog(p.name + " rolled " + diceValue + " (no legal moves).", p.color);
        host.setStatus(p.name + " rolled " + diceValue + " — No legal moves, passing turn", "warning");

        const tokenSnap = gameToken;
        scheduleTimeout(function () {
          if (gameToken !== tokenSnap) return;
          advanceToNextPlayer();
        }, 850);
        return;
      }

      phase = "await_move";
      updateDiceUi(false);
      updateStatusBanner();
      renderTokens();

      if (!p.isHuman) {
        const tokenSnap = gameToken;
        scheduleTimeout(function () {
          if (gameToken !== tokenSnap || phase !== "await_move") return;
          const chosen = chooseAiMove(currentTurnIdx, legalMoves, diceValue);
          executeMove(chosen);
        }, 480);
      }
    }

    function onHumanSelectToken(tokenIdx) {
      if (phase !== "await_move") return;
      const p = players[currentTurnIdx];
      if (!p.isHuman) return;
      const move = legalMoves.find(function (m) { return m.tokenIdx === tokenIdx; });
      if (!move) return;
      executeMove(move);
    }

    function executeMove(move) {
      phase = "animating";
      legalMoves = [];
      const tokenSnap = gameToken;
      const p = players[currentTurnIdx];

      updateDiceUi(false);
      renderTokens();

      // Leaving yard -> single jump to start tile
      if (move.from === -1) {
        p.tokens[move.tokenIdx] = 0;
        global.ArcadeAudio.move();
        renderTokens();
        addLog(p.name + " rolled 6 and entered the board!", p.color);
        scheduleTimeout(function () {
          if (gameToken === tokenSnap) completeMoveLanding(move);
        }, 280);
        return;
      }

      // Step-by-step animated hopping
      let stepProg = move.from;
      function hopNext() {
        if (gameToken !== tokenSnap) return;
        stepProg += 1;
        p.tokens[move.tokenIdx] = stepProg;
        global.ArcadeAudio.move();
        renderTokens();

        if (stepProg < move.to) {
          scheduleTimeout(hopNext, 130);
        } else {
          scheduleTimeout(function () {
            if (gameToken === tokenSnap) completeMoveLanding(move);
          }, 160);
        }
      }
      hopNext();
    }

    function completeMoveLanding(move) {
      const p = players[currentTurnIdx];
      let didCapture = false;

      if (move.to >= 0 && move.to <= 50) {
        const landedGlobal = globalIndexFor(p.color, move.to);
        const hits = getOpponentsAtGlobal(currentTurnIdx, landedGlobal);
        if (hits.length > 0) {
          didCapture = true;
          hits.forEach(function (hit) {
            players[hit.playerIdx].tokens[hit.tokenIdx] = -1;
            p.captures += 1;
            if (p.isHuman) totalCapturesByHuman += 1;
            addLog(p.name + " captured " + players[hit.playerIdx].name + "! Bonus roll!", p.color);
          });
          global.ArcadeAudio.capture();
          renderTokens();
        } else {
          addLog(p.name + " moved token " + diceValue + " spaces.", p.color);
        }
      } else if (move.to === 56) {
        global.ArcadeAudio.eat();
        addLog(p.name + " brought a token Home!", p.color);
      } else {
        addLog(p.name + " advanced inside Home Column.", p.color);
      }

      renderPlayersSidebar();

      // Check victory (all 4 tokens at 56)
      const allHome = p.tokens.every(function (prog) { return prog === 56; });
      if (allHome) {
        finishLudoMatch(p);
        return;
      }

      // Bonus roll on rolling a 6 or capturing
      if (diceValue === 6 || didCapture) {
        const reason = diceValue === 6 && didCapture
          ? "Rolled 6 + Capture"
          : diceValue === 6
          ? "Rolled 6"
          : "Capture";
        host.setStatus(p.name + " earned a Bonus Roll (" + reason + ")!", "success");
        diceValue = null;
        scheduleTimeout(function () {
          if (phase !== "gameover") beginTurn();
        }, 420);
      } else {
        advanceToNextPlayer();
      }
    }

    function finishLudoMatch(winner) {
      phase = "gameover";
      clearAllTimers();
      updateDiceUi(false);
      renderPlayersSidebar();

      const humanWon = winner.isHuman;
      if (humanWon) {
        global.ArcadeAudio.win();
        host.setStatus("Victory! All 4 " + winner.name + " tokens reached Home!", "success");
      } else {
        global.ArcadeAudio.lose();
        host.setStatus(winner.name + " (AI) won the race to Home!", "danger");
      }

      const humanPlayer = players.find(function (p) { return p.isHuman; });
      const humanHome = humanPlayer
        ? humanPlayer.tokens.filter(function (pr) { return pr === 56; }).length
        : 0;

      host.showResult({
        outcome: humanWon ? "win" : "lose",
        title: humanWon ? "You Won Ludo!" : winner.name + " (AI) Wins!",
        subtitle: humanWon
          ? "Your " + winner.name + " tokens conquered the board!"
          : winner.name + " got all 4 tokens home first on " + config.difficulty + " difficulty.",
        stats: [
          { label: "Winner", value: winner.name },
          { label: "Total Rolls", value: turnCount },
          { label: "Your Tokens Home", value: humanHome + "/4" },
          { label: "Your Captures", value: totalCapturesByHuman }
        ]
      });
    }

    function handleKeyDown(e) {
      if (phase !== "await_roll") return;
      const activePlayer = players[currentTurnIdx];
      if (!activePlayer || !activePlayer.isHuman) return;
      if (e.key === " " || e.key === "Spacebar" || e.key === "Enter") {
        // Only hijack Space if not focused on another topbar button
        if (document.activeElement && document.activeElement.closest(".persistent-controls")) return;
        e.preventDefault();
        triggerRoll();
      }
    }

    let listenersBound = false;
    function bindListeners() {
      if (listenersBound) return;
      listenersBound = true;
      els.rollBtn.addEventListener("click", triggerRoll);
      els.rollCta.addEventListener("click", triggerRoll);
      global.addEventListener("keydown", handleKeyDown);
    }

    return {
      start: function (newConfig, hostApi) {
        host = hostApi;
        config = newConfig;
        buildBoardGrid();
        bindListeners();
        this.restart();
      },
      restart: function () {
        clearAllTimers();
        gameToken += 1;
        diceValue = null;
        legalMoves = [];
        turnCount = 0;
        totalCapturesByHuman = 0;
        els.logList.innerHTML = "";

        createPlayers();
        initTokenElements();
        const firstPlayer = players[currentTurnIdx];
        addLog("Match started (" + players.length + " players). " + firstPlayer.name + " rolls first.", firstPlayer.color);
        beginTurn();
      },
      destroy: function () {
        phase = "idle";
        gameToken += 1;
        clearAllTimers();
      }
    };
  })();

  global.LudoGame = LudoGame;
})(window);
