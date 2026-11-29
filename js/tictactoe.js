(function (global) {
  "use strict";

  const WIN_LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
  ];

  // Center coordinates in 300x300 SVG viewBox matching the 3x3 CSS grid centers
  const CELL_CENTERS = [
    [47, 47], [150, 47], [253, 47],
    [47, 150], [150, 150], [253, 150],
    [47, 253], [150, 253], [253, 253]
  ];

  function createSvgMark(symbol) {
    if (symbol === "X") {
      return (
        '<svg class="ttt-mark mark-x" viewBox="0 0 100 100" aria-hidden="true">' +
        '<path d="M22 22 L78 78"></path>' +
        '<path d="M78 22 L22 78"></path>' +
        "</svg>"
      );
    }
    return (
      '<svg class="ttt-mark mark-o" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="30"></circle>' +
      "</svg>"
    );
  }

  const TicTacToeGame = (function () {
    let host = null;
    let config = null;
    let board = Array(9).fill(null);
    let playerSymbol = "X";
    let aiSymbol = "O";
    let currentTurn = "player"; // "player" | "ai"
    let active = false;
    let aiTimer = null;
    let roundToken = 0;

    const scores = { player: 0, ai: 0, draws: 0 };

    const els = {
      board: document.getElementById("ttt-board"),
      winLine: document.getElementById("ttt-win-line"),
      scorePlayer: document.getElementById("ttt-score-player"),
      scoreDraws: document.getElementById("ttt-score-draws"),
      scoreAi: document.getElementById("ttt-score-ai"),
      playerSym: document.getElementById("ttt-player-sym"),
      aiSym: document.getElementById("ttt-ai-sym"),
      caption: document.getElementById("ttt-meta-caption")
    };

    function clearAiTimer() {
      if (aiTimer !== null) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
    }

    function checkWinner(state) {
      for (let i = 0; i < WIN_LINES.length; i++) {
        const [a, b, c] = WIN_LINES[i];
        if (state[a] && state[a] === state[b] && state[a] === state[c]) {
          return { winner: state[a], line: WIN_LINES[i] };
        }
      }
      if (state.every(function (cell) { return cell !== null; })) {
        return { winner: "draw", line: null };
      }
      return null;
    }

    function getOpenCells(state) {
      const open = [];
      for (let i = 0; i < 9; i++) {
        if (state[i] === null) open.push(i);
      }
      return open;
    }

    function findImmediateWinningMove(state, sym) {
      const open = getOpenCells(state);
      for (let i = 0; i < open.length; i++) {
        const idx = open[i];
        state[idx] = sym;
        const result = checkWinner(state);
        state[idx] = null;
        if (result && result.winner === sym) {
          return idx;
        }
      }
      return -1;
    }

    function pickRandom(arr) {
      return arr[Math.floor(Math.random() * arr.length)];
    }

    function minimax(state, depth, isMaximizing, alpha, beta) {
      const result = checkWinner(state);
      if (result) {
        if (result.winner === aiSymbol) return 10 - depth;
        if (result.winner === playerSymbol) return depth - 10;
        return 0;
      }

      if (isMaximizing) {
        let best = -Infinity;
        for (let i = 0; i < 9; i++) {
          if (state[i] === null) {
            state[i] = aiSymbol;
            const score = minimax(state, depth + 1, false, alpha, beta);
            state[i] = null;
            if (score > best) best = score;
            if (best > alpha) alpha = best;
            if (beta <= alpha) break;
          }
        }
        return best;
      } else {
        let best = Infinity;
        for (let i = 0; i < 9; i++) {
          if (state[i] === null) {
            state[i] = playerSymbol;
            const score = minimax(state, depth + 1, true, alpha, beta);
            state[i] = null;
            if (score < best) best = score;
            if (best < beta) beta = best;
            if (beta <= alpha) break;
          }
        }
        return best;
      }
    }

    function chooseAiMove() {
      const open = getOpenCells(board);
      if (open.length === 0) return -1;

      const diff = config.difficulty;

      if (diff === "easy") {
        return pickRandom(open);
      }

      if (diff === "medium") {
        // Always take immediate winning move
        const winMove = findImmediateWinningMove(board, aiSymbol);
        if (winMove !== -1) return winMove;

        // Block obvious threat most of the time, with occasional non-optimal slip
        const blockMove = findImmediateWinningMove(board, playerSymbol);
        if (blockMove !== -1 && Math.random() < 0.85) {
          return blockMove;
        }

        return pickRandom(open);
      }

      // Hard: Unbeatable Minimax (randomized among equally optimal moves)
      if (open.length === 9) {
        // Optimal openings on empty board (center or corners) for instant response
        return pickRandom([0, 2, 4, 6, 8]);
      }

      let bestScore = -Infinity;
      let bestMoves = [];

      for (let i = 0; i < open.length; i++) {
        const idx = open[i];
        board[idx] = aiSymbol;
        const score = minimax(board, 0, false, -Infinity, Infinity);
        board[idx] = null;

        if (score > bestScore) {
          bestScore = score;
          bestMoves = [idx];
        } else if (score === bestScore) {
          bestMoves.push(idx);
        }
      }

      return pickRandom(bestMoves);
    }

    function renderBoard() {
      els.board.innerHTML = "";
      for (let i = 0; i < 9; i++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ttt-cell";
        btn.dataset.index = String(i);
        btn.setAttribute("role", "gridcell");
        btn.setAttribute("aria-label", "Row " + (Math.floor(i / 3) + 1) + " Column " + ((i % 3) + 1));
        btn.addEventListener("click", onCellClick);
        els.board.appendChild(btn);
      }
      hideWinLine();
    }

    function updateCell(idx, symbol) {
      const btn = els.board.children[idx];
      if (!btn) return;
      btn.innerHTML = createSvgMark(symbol);
      btn.disabled = true;
      btn.setAttribute("aria-label", btn.getAttribute("aria-label") + ", marked " + symbol);
    }

    function lockAllCells() {
      for (let i = 0; i < els.board.children.length; i++) {
        els.board.children[i].disabled = true;
      }
    }

    function hideWinLine() {
      els.winLine.classList.remove("is-visible");
      els.winLine.removeAttribute("stroke-dasharray");
      els.winLine.removeAttribute("stroke-dashoffset");
    }

    function showWinLine(line) {
      const [a, b, c] = line;
      [a, b, c].forEach(function (idx) {
        if (els.board.children[idx]) {
          els.board.children[idx].classList.add("is-win");
        }
      });

      const p1 = CELL_CENTERS[a];
      const p2 = CELL_CENTERS[c];
      const dx = p2[0] - p1[0];
      const dy = p2[1] - p1[1];
      const len = Math.hypot(dx, dy) + 32;
      const ux = dx / Math.hypot(dx, dy);
      const uy = dy / Math.hypot(dx, dy);

      els.winLine.setAttribute("x1", String(p1[0] - ux * 16));
      els.winLine.setAttribute("y1", String(p1[1] - uy * 16));
      els.winLine.setAttribute("x2", String(p2[0] + ux * 16));
      els.winLine.setAttribute("y2", String(p2[1] + uy * 16));
      els.winLine.setAttribute("stroke-dasharray", String(len));
      els.winLine.setAttribute("stroke-dashoffset", String(len));

      requestAnimationFrame(function () {
        els.winLine.classList.add("is-visible");
        els.winLine.setAttribute("stroke-dashoffset", "0");
      });
    }

    function updateScoreboard() {
      els.playerSym.textContent = playerSymbol;
      els.aiSym.textContent = aiSymbol;
      els.scorePlayer.textContent = String(scores.player);
      els.scoreDraws.textContent = String(scores.draws);
      els.scoreAi.textContent = String(scores.ai);
    }

    function updateStatus() {
      if (!active) return;
      if (currentTurn === "player") {
        host.setStatus("Your Turn (" + playerSymbol + ") — Place your mark", "default");
        els.caption.textContent = "Click an empty square to place " + playerSymbol;
      } else {
        host.setStatus("AI Turn (" + aiSymbol + ") — Thinking...", "warning");
        els.caption.textContent = "Waiting for AI (" + config.difficulty + ")...";
      }
    }

    function finishMatch(result) {
      active = false;
      clearAiTimer();
      lockAllCells();

      if (result.winner === "draw") {
        scores.draws += 1;
        updateScoreboard();
        host.setStatus("Match Drawn — Well Played!", "warning");
        els.caption.textContent = "Stalemate! Neither side completed a line.";
        global.ArcadeAudio.draw();

        host.showResult({
          outcome: "draw",
          title: "It's a Draw!",
          subtitle: "Both sides defended well on the 3×3 grid.",
          stats: [
            { label: "Your Wins", value: scores.player },
            { label: "AI Wins", value: scores.ai },
            { label: "Draws", value: scores.draws },
            { label: "Difficulty", value: config.difficulty.toUpperCase() }
          ]
        });
        return;
      }

      showWinLine(result.line);
      const playerWon = result.winner === playerSymbol;

      if (playerWon) {
        scores.player += 1;
        updateScoreboard();
        host.setStatus("Victory! You aligned three " + playerSymbol + "s!", "success");
        els.caption.textContent = "Winning line highlighted!";
        global.ArcadeAudio.win();

        host.showResult({
          outcome: "win",
          title: "You Win!",
          subtitle: "You connected three " + playerSymbol + "s against " + config.difficulty + " AI.",
          stats: [
            { label: "Your Wins", value: scores.player },
            { label: "AI Wins", value: scores.ai },
            { label: "Draws", value: scores.draws },
            { label: "Symbol", value: playerSymbol }
          ]
        });
      } else {
        scores.ai += 1;
        updateScoreboard();
        host.setStatus("AI Wins with three " + aiSymbol + "s!", "danger");
        els.caption.textContent = "Better luck next round!";
        global.ArcadeAudio.lose();

        host.showResult({
          outcome: "lose",
          title: "AI Wins!",
          subtitle: "The " + config.difficulty + " AI completed a line of " + aiSymbol + "s.",
          stats: [
            { label: "Your Wins", value: scores.player },
            { label: "AI Wins", value: scores.ai },
            { label: "Draws", value: scores.draws },
            { label: "AI Symbol", value: aiSymbol }
          ]
        });
      }
    }

    function makeMove(idx, who) {
      if (!active || board[idx] !== null) return;
      const symbol = who === "player" ? playerSymbol : aiSymbol;
      board[idx] = symbol;
      updateCell(idx, symbol);
      global.ArcadeAudio.move();

      const result = checkWinner(board);
      if (result) {
        const tokenSnapshot = roundToken;
        setTimeout(function () {
          if (roundToken === tokenSnapshot) {
            finishMatch(result);
          }
        }, 320);
        active = false;
        return;
      }

      currentTurn = who === "player" ? "ai" : "player";
      updateStatus();

      if (currentTurn === "ai") {
        scheduleAiMove();
      }
    }

    function scheduleAiMove() {
      clearAiTimer();
      const tokenSnapshot = roundToken;
      aiTimer = setTimeout(function () {
        if (!active || roundToken !== tokenSnapshot || currentTurn !== "ai") return;
        const moveIdx = chooseAiMove();
        if (moveIdx !== -1) {
          makeMove(moveIdx, "ai");
        }
      }, 420);
    }

    function onCellClick(e) {
      if (!active || currentTurn !== "player") return;
      const idx = Number(e.currentTarget.dataset.index);
      if (Number.isNaN(idx) || board[idx] !== null) return;
      makeMove(idx, "player");
    }

    function resolveFirstTurn() {
      if (config.tttFirst === "random") {
        return Math.random() < 0.5 ? "player" : "ai";
      }
      return config.tttFirst;
    }

    return {
      start: function (newConfig, hostApi) {
        host = hostApi;
        config = newConfig;
        this.restart();
      },
      restart: function () {
        clearAiTimer();
        roundToken += 1;
        board = Array(9).fill(null);
        playerSymbol = config.tttSymbol === "O" ? "O" : "X";
        aiSymbol = playerSymbol === "X" ? "O" : "X";
        currentTurn = resolveFirstTurn();
        active = true;

        updateScoreboard();
        renderBoard();
        updateStatus();

        if (currentTurn === "ai") {
          scheduleAiMove();
        }
      },
      destroy: function () {
        active = false;
        roundToken += 1;
        clearAiTimer();
      }
    };
  })();

  global.TicTacToeGame = TicTacToeGame;
})(window);
