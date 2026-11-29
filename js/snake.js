(function (global) {
  "use strict";

  const GRID_SIZE = 20;
  const POINTS_PER_FOOD = 10;

  const DIR_VECTORS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };

  const OPPOSITE_DIR = {
    up: "down",
    down: "up",
    left: "right",
    right: "left"
  };

  const DIFFICULTY_SETTINGS = {
    easy: { tickMs: 165, wrapWalls: true, obstacleCount: 0, label: "Slow · Wrap Walls" },
    medium: { tickMs: 115, wrapWalls: false, obstacleCount: 0, label: "Moderate · Solid Walls" },
    hard: { tickMs: 82, wrapWalls: false, obstacleCount: 16, label: "Fast · Solid + Obstacles" }
  };

  function cellKey(x, y) {
    return x + "," + y;
  }

  function loadSessionHighScore() {
    try {
      const val = sessionStorage.getItem("arcade_snake_highscore");
      const parsed = Number(val);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch (err) {
      return 0;
    }
  }

  function saveSessionHighScore(val) {
    try {
      sessionStorage.setItem("arcade_snake_highscore", String(val));
    } catch (err) {
      // Ignore storage errors
    }
  }

  const SnakeGame = (function () {
    let host = null;
    let config = null;

    let snake = [];
    let currentDir = "right";
    let dirQueue = [];
    let food = null;
    let obstacles = new Set();
    let score = 0;
    let sessionHigh = loadSessionHighScore();

    let loopTimer = null;
    let animFrame = null;
    let running = false;
    let paused = false;
    let gameOver = false;
    let pulsePhase = 0;

    let touchStartX = null;
    let touchStartY = null;

    const els = {
      canvas: document.getElementById("snake-canvas"),
      score: document.getElementById("snake-score"),
      highScore: document.getElementById("snake-highscore"),
      rulesTag: document.getElementById("snake-rules-tag"),
      pauseBtn: document.getElementById("snake-pause-btn"),
      resumeBtn: document.getElementById("snake-resume-btn"),
      pauseOverlay: document.getElementById("snake-pause-overlay")
    };

    const ctx = els.canvas.getContext("2d");

    function setupCanvasDpi() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const cssSize = 520;
      els.canvas.width = cssSize * dpr;
      els.canvas.height = cssSize * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function createInitialSnake(startMode, dirName) {
      const vec = DIR_VECTORS[dirName];
      let headX = 10;
      let headY = 10;

      if (startMode === "random") {
        // Guarantee room behind for 2 tail segments AND at least 6 cells clear ahead
        const minX = vec.x === 1 ? 3 : vec.x === -1 ? 6 : 2;
        const maxX = vec.x === 1 ? GRID_SIZE - 7 : vec.x === -1 ? GRID_SIZE - 4 : GRID_SIZE - 3;
        const minY = vec.y === 1 ? 3 : vec.y === -1 ? 6 : 2;
        const maxY = vec.y === 1 ? GRID_SIZE - 7 : vec.y === -1 ? GRID_SIZE - 4 : GRID_SIZE - 3;

        headX = minX + Math.floor(Math.random() * (maxX - minX + 1));
        headY = minY + Math.floor(Math.random() * (maxY - minY + 1));
      }

      return [
        { x: headX, y: headY },
        { x: headX - vec.x, y: headY - vec.y },
        { x: headX - vec.x * 2, y: headY - vec.y * 2 }
      ];
    }

    function buildProtectedZone(initialSnake, dirName) {
      const zone = new Set();
      const head = initialSnake[0];
      const vec = DIR_VECTORS[dirName];

      // Protect snake body and immediate 1-cell halo around snake
      initialSnake.forEach(function (seg) {
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            const nx = seg.x + dx;
            const ny = seg.y + dy;
            if (nx >= 0 && nx < GRID_SIZE && ny >= 0 && ny < GRID_SIZE) {
              zone.add(cellKey(nx, ny));
            }
          }
        }
      });

      // Protect a generous 8-cell forward corridor (with 1-cell lateral buffer on first 4 steps)
      for (let step = 1; step <= 8; step++) {
        const cx = head.x + vec.x * step;
        const cy = head.y + vec.y * step;
        if (cx < 0 || cx >= GRID_SIZE || cy < 0 || cy >= GRID_SIZE) break;
        zone.add(cellKey(cx, cy));
        if (step <= 4) {
          const px = -vec.y;
          const py = vec.x;
          if (cx + px >= 0 && cx + px < GRID_SIZE && cy + py >= 0 && cy + py < GRID_SIZE) {
            zone.add(cellKey(cx + px, cy + py));
          }
          if (cx - px >= 0 && cx - px < GRID_SIZE && cy - py >= 0 && cy - py < GRID_SIZE) {
            zone.add(cellKey(cx - px, cy - py));
          }
        }
      }

      return zone;
    }

    function isBoardPlayableWithObstacles(obsSet, startCell) {
      const totalOpen = GRID_SIZE * GRID_SIZE - obsSet.size;
      const visited = new Set();
      const queue = [startCell];
      visited.add(cellKey(startCell.x, startCell.y));

      let qi = 0;
      const dirs = [
        { x: 1, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: -1 }
      ];

      while (qi < queue.length) {
        const cur = queue[qi++];
        let openNeighbors = 0;

        for (let i = 0; i < 4; i++) {
          const nx = cur.x + dirs[i].x;
          const ny = cur.y + dirs[i].y;
          if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) continue;
          const k = cellKey(nx, ny);
          if (obsSet.has(k)) continue;
          openNeighbors += 1;
          if (!visited.has(k)) {
            visited.add(k);
            queue.push({ x: nx, y: ny });
          }
        }

        // Prevent dead-end 1-exit pockets that could trap food
        if (openNeighbors < 2) {
          return false;
        }
      }

      return visited.size === totalOpen;
    }

    function generateObstacles(count, initialSnake, dirName) {
      const obs = new Set();
      if (count <= 0) return obs;

      const protectedZone = buildProtectedZone(initialSnake, dirName);
      const candidates = [];

      for (let x = 0; x < GRID_SIZE; x++) {
        for (let y = 0; y < GRID_SIZE; y++) {
          const k = cellKey(x, y);
          if (!protectedZone.has(k)) {
            candidates.push({ x: x, y: y, key: k });
          }
        }
      }

      // Fisher-Yates shuffle
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = candidates[i];
        candidates[i] = candidates[j];
        candidates[j] = tmp;
      }

      for (let i = 0; i < candidates.length && obs.size < count; i++) {
        const c = candidates[i];
        obs.add(c.key);
        if (!isBoardPlayableWithObstacles(obs, initialSnake[0])) {
          obs.delete(c.key);
        }
      }

      return obs;
    }

    function spawnFood() {
      const occupied = new Set(obstacles);
      snake.forEach(function (seg) {
        occupied.add(cellKey(seg.x, seg.y));
      });

      const emptyCells = [];
      for (let x = 0; x < GRID_SIZE; x++) {
        for (let y = 0; y < GRID_SIZE; y++) {
          if (!occupied.has(cellKey(x, y))) {
            emptyCells.push({ x: x, y: y });
          }
        }
      }

      if (emptyCells.length === 0) return null;
      return emptyCells[Math.floor(Math.random() * emptyCells.length)];
    }

    function updateHud() {
      els.score.textContent = String(score);
      els.highScore.textContent = String(sessionHigh);
      const diffCfg = DIFFICULTY_SETTINGS[config.difficulty];
      els.rulesTag.textContent = diffCfg.label;
      els.pauseBtn.textContent = paused ? "Resume" : "Pause";
      els.pauseOverlay.classList.toggle("is-hidden", !paused || gameOver);
    }

    function updateStatusBanner() {
      if (gameOver) return;
      if (paused) {
        host.setStatus("Game Paused — Press Space or Resume to continue", "warning");
        return;
      }
      const modeText = config.difficulty === "easy"
        ? "Wrap-Around Walls Active"
        : config.difficulty === "medium"
        ? "Avoid Solid Walls & Self"
        : "Fast Speed · Avoid Walls & Obstacles";
      host.setStatus("Snake Running · Score: " + score + " (" + modeText + ")", "default");
    }

    function enqueueDirection(nextDir) {
      if (!running || paused || gameOver) return;
      if (!DIR_VECTORS[nextDir]) return;

      const lastPlanned = dirQueue.length > 0 ? dirQueue[dirQueue.length - 1] : currentDir;
      if (nextDir === lastPlanned || nextDir === OPPOSITE_DIR[lastPlanned]) {
        return;
      }
      if (dirQueue.length < 2) {
        dirQueue.push(nextDir);
      }
    }

    function togglePause() {
      if (!running || gameOver) return;
      paused = !paused;
      global.ArcadeAudio.click();
      updateHud();
      updateStatusBanner();
    }

    function endSnakeGame(victory, reason) {
      running = false;
      gameOver = true;
      paused = false;
      clearInterval(loopTimer);
      loopTimer = null;
      updateHud();

      if (victory) {
        global.ArcadeAudio.win();
        host.setStatus("Incredible! You filled the entire arena!", "success");
        host.showResult({
          outcome: "win",
          title: "Arena Cleared!",
          subtitle: reason,
          stats: [
            { label: "Final Score", value: score },
            { label: "Session High", value: sessionHigh },
            { label: "Length", value: snake.length },
            { label: "Difficulty", value: config.difficulty.toUpperCase() }
          ]
        });
      } else {
        global.ArcadeAudio.lose();
        host.setStatus("Game Over — " + reason + " · Final Score: " + score, "danger");
        host.showResult({
          outcome: "lose",
          title: "Game Over",
          subtitle: reason,
          stats: [
            { label: "Final Score", value: score },
            { label: "Session High", value: sessionHigh },
            { label: "Snake Length", value: snake.length },
            { label: "Difficulty", value: config.difficulty.toUpperCase() }
          ]
        });
      }
    }

    function stepTick() {
      if (!running || paused || gameOver) return;

      if (dirQueue.length > 0) {
        currentDir = dirQueue.shift();
      }

      const vec = DIR_VECTORS[currentDir];
      const diffCfg = DIFFICULTY_SETTINGS[config.difficulty];
      let nextX = snake[0].x + vec.x;
      let nextY = snake[0].y + vec.y;

      // Wall handling
      if (diffCfg.wrapWalls) {
        nextX = (nextX + GRID_SIZE) % GRID_SIZE;
        nextY = (nextY + GRID_SIZE) % GRID_SIZE;
      } else if (nextX < 0 || nextX >= GRID_SIZE || nextY < 0 || nextY >= GRID_SIZE) {
        endSnakeGame(false, "You crashed into the arena wall.");
        return;
      }

      // Obstacle collision (Hard mode)
      if (obstacles.has(cellKey(nextX, nextY))) {
        endSnakeGame(false, "You collided with a static obstacle.");
        return;
      }

      const willEat = food && nextX === food.x && nextY === food.y;

      // Self collision (tail tip vacates unless eating)
      const bodyLimit = willEat ? snake.length : snake.length - 1;
      for (let i = 0; i < bodyLimit; i++) {
        if (snake[i].x === nextX && snake[i].y === nextY) {
          endSnakeGame(false, "You ran into your own tail.");
          return;
        }
      }

      snake.unshift({ x: nextX, y: nextY });

      if (willEat) {
        score += POINTS_PER_FOOD;
        if (score > sessionHigh) {
          sessionHigh = score;
          saveSessionHighScore(sessionHigh);
        }
        global.ArcadeAudio.eat();
        food = spawnFood();
        updateHud();
        updateStatusBanner();

        if (!food) {
          draw();
          endSnakeGame(true, "You consumed every available target!");
          return;
        }
      } else {
        snake.pop();
      }
    }

    function drawRoundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function draw() {
      const size = 520;
      const cell = size / GRID_SIZE;

      // Arena background
      ctx.fillStyle = "#04100b";
      ctx.fillRect(0, 0, size, size);

      // Subtle grid lines
      ctx.strokeStyle = "rgba(16, 185, 129, 0.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < GRID_SIZE; i++) {
        const pos = i * cell;
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, size);
        ctx.moveTo(0, pos);
        ctx.lineTo(size, pos);
      }
      ctx.stroke();

      // Wall indicator border (dashed cyan-emerald on wrap mode, glowing solid on solid mode)
      const diffCfg = config ? DIFFICULTY_SETTINGS[config.difficulty] : DIFFICULTY_SETTINGS.medium;
      ctx.save();
      ctx.lineWidth = 3;
      if (diffCfg.wrapWalls) {
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = "rgba(52, 211, 153, 0.35)";
      } else {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.55)";
      }
      ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
      ctx.restore();

      // Static obstacles (Hard mode)
      if (obstacles.size > 0) {
        obstacles.forEach(function (key) {
          const parts = key.split(",");
          const ox = Number(parts[0]) * cell;
          const oy = Number(parts[1]) * cell;
          ctx.fillStyle = "#334155";
          drawRoundRect(ox + 2.5, oy + 2.5, cell - 5, cell - 5, 5);
          ctx.fill();

          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Diagonal hazard mark
          ctx.strokeStyle = "rgba(248, 113, 113, 0.65)";
          ctx.beginPath();
          ctx.moveTo(ox + 7, oy + 7);
          ctx.lineTo(ox + cell - 7, oy + cell - 7);
          ctx.moveTo(ox + cell - 7, oy + 7);
          ctx.lineTo(ox + 7, oy + cell - 7);
          ctx.stroke();
        });
      }

      // Pulsing Food
      if (food) {
        pulsePhase += 0.1;
        const pulse = 1 + Math.sin(pulsePhase) * 0.1;
        const fx = (food.x + 0.5) * cell;
        const fy = (food.y + 0.5) * cell;
        const radius = (cell * 0.34) * pulse;

        ctx.save();
        ctx.shadowColor = "#fb7185";
        ctx.shadowBlur = 14;
        ctx.fillStyle = "#f43f5e";
        ctx.beginPath();
        ctx.arc(fx, fy, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fda4af";
        ctx.beginPath();
        ctx.arc(fx - radius * 0.28, fy - radius * 0.28, radius * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Snake segments (draw tail to head)
      for (let i = snake.length - 1; i >= 0; i--) {
        const seg = snake[i];
        const sx = seg.x * cell;
        const sy = seg.y * cell;
        const ratio = 1 - i / Math.max(snake.length + 2, 4);

        if (i === 0) {
          ctx.save();
          ctx.shadowColor = "#34d399";
          ctx.shadowBlur = 12;
          ctx.fillStyle = "#6ee7b7";
          drawRoundRect(sx + 1.5, sy + 1.5, cell - 3, cell - 3, 7);
          ctx.fill();
          ctx.restore();

          // Directional Eyes
          const v = DIR_VECTORS[currentDir];
          const cx = sx + cell * 0.5 + v.x * cell * 0.16;
          const cy = sy + cell * 0.5 + v.y * cell * 0.16;
          const px = -v.y * cell * 0.18;
          const py = v.x * cell * 0.18;

          ctx.fillStyle = "#042f2e";
          ctx.beginPath();
          ctx.arc(cx + px, cy + py, 2.7, 0, Math.PI * 2);
          ctx.arc(cx - px, cy - py, 2.7, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const greenVal = Math.round(135 + ratio * 75);
          ctx.fillStyle = "rgb(16, " + greenVal + ", 110)";
          drawRoundRect(sx + 2.2, sy + 2.2, cell - 4.4, cell - 4.4, 5.5);
          ctx.fill();
        }
      }
    }

    function renderLoop() {
      draw();
      if (running) {
        animFrame = requestAnimationFrame(renderLoop);
      }
    }

    function handleKeyDown(e) {
      if (!running) return;
      const key = e.key;
      let dir = null;

      if (key === "ArrowUp" || key === "w" || key === "W") dir = "up";
      else if (key === "ArrowDown" || key === "s" || key === "S") dir = "down";
      else if (key === "ArrowLeft" || key === "a" || key === "A") dir = "left";
      else if (key === "ArrowRight" || key === "d" || key === "D") dir = "right";
      else if (key === " " || key === "Spacebar" || key === "p" || key === "P") {
        e.preventDefault();
        togglePause();
        return;
      }

      if (dir) {
        e.preventDefault();
        if (paused) togglePause();
        enqueueDirection(dir);
      }
    }

    function bindStaticListeners() {
      global.addEventListener("keydown", handleKeyDown);

      document.querySelectorAll(".dpad-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (paused) togglePause();
          enqueueDirection(btn.dataset.dir);
        });
      });

      els.pauseBtn.addEventListener("click", togglePause);
      els.resumeBtn.addEventListener("click", togglePause);

      // Touch swipe support on canvas
      els.canvas.addEventListener("touchstart", function (e) {
        if (e.touches.length > 0) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        }
      }, { passive: true });

      els.canvas.addEventListener("touchend", function (e) {
        if (touchStartX === null || touchStartY === null || e.changedTouches.length === 0) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        touchStartX = null;
        touchStartY = null;

        if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          enqueueDirection(dx > 0 ? "right" : "left");
        } else {
          enqueueDirection(dy > 0 ? "down" : "up");
        }
      }, { passive: true });
    }

    let listenersBound = false;

    return {
      getSessionHighScore: function () {
        return sessionHigh;
      },
      start: function (newConfig, hostApi) {
        host = hostApi;
        config = newConfig;
        if (!listenersBound) {
          bindStaticListeners();
          listenersBound = true;
        }
        setupCanvasDpi();
        this.restart();
      },
      restart: function () {
        clearInterval(loopTimer);
        cancelAnimationFrame(animFrame);

        currentDir = config.snakeDir || "right";
        dirQueue = [];
        score = 0;
        paused = false;
        gameOver = false;
        running = true;

        snake = createInitialSnake(config.snakeStart || "center", currentDir);
        const diffCfg = DIFFICULTY_SETTINGS[config.difficulty] || DIFFICULTY_SETTINGS.medium;
        obstacles = generateObstacles(diffCfg.obstacleCount, snake, currentDir);
        food = spawnFood();

        updateHud();
        updateStatusBanner();
        draw();

        loopTimer = setInterval(stepTick, diffCfg.tickMs);
        animFrame = requestAnimationFrame(renderLoop);
      },
      destroy: function () {
        running = false;
        paused = false;
        clearInterval(loopTimer);
        loopTimer = null;
        cancelAnimationFrame(animFrame);
        animFrame = null;
      }
    };
  })();

  global.SnakeGame = SnakeGame;
})(window);
