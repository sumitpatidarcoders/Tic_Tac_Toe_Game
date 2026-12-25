(() => {
    "use strict";

    /* ======================================================================
       Constants
       ====================================================================== */

    const STORAGE_KEY = "tic_tac_toe_studio_v1";
    const WIN_PATTERNS = [
        [0, 1, 2],
        [3, 4, 5],
        [6, 7, 8],
        [0, 3, 6],
        [1, 4, 7],
        [2, 5, 8],
        [0, 4, 8],
        [2, 4, 6],
    ];
    const INFINITE_MAX_MARKS = 3;

    const DEFAULT_SETTINGS = {
        theme: "light",
        muted: false,
        mode: "ai",          // "ai" | "pvp"
        rule: "classic",     // "classic" | "infinite"
        difficulty: "impossible", // "easy" | "medium" | "impossible"
        firstTurnRule: "alternate", // "alternate" | "X" | "O"
        nameX: "",
        nameO: "",
    };

    const DEFAULT_STATS = {
        X: 0,
        O: 0,
        draw: 0,
        streakPlayer: null,
        streakCount: 0,
    };

    /* ======================================================================
       Storage Wrapper
       ====================================================================== */

    const Storage = {
        load() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (!raw) {
                    return {
                        settings: { ...DEFAULT_SETTINGS },
                        stats: { ...DEFAULT_STATS },
                    };
                }
                const parsed = JSON.parse(raw);
                return {
                    settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
                    stats: { ...DEFAULT_STATS, ...(parsed.stats || {}) },
                };
            } catch {
                return {
                    settings: { ...DEFAULT_SETTINGS },
                    stats: { ...DEFAULT_STATS },
                };
            }
        },
        save(settings, stats) {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings, stats }));
            } catch {
                // Ignore storage quota / privacy mode errors
            }
        },
    };

    /* ======================================================================
       Web Audio API Sound Synthesizer (Zero external files)
       ====================================================================== */

    const AudioEngine = {
        ctx: null,
        muted: false,

        ensureContext() {
            if (this.muted) return null;
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            if (!this.ctx) {
                this.ctx = new AudioCtx();
            }
            if (this.ctx.state === "suspended") {
                this.ctx.resume().catch(() => {});
            }
            return this.ctx;
        },

        playTone({ type = "sine", freqStart, freqEnd, duration, gainPeak = 0.08, delay = 0 }) {
            const ctx = this.ensureContext();
            if (!ctx) return;

            const start = ctx.currentTime + delay;
            const end = start + duration;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = type;
            osc.frequency.setValueAtTime(freqStart, start);
            if (freqEnd && freqEnd !== freqStart) {
                osc.frequency.exponentialRampToValueAtTime(freqEnd, end);
            }

            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
            gain.gain.exponentialRampToValueAtTime(0.0001, end);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(end + 0.02);
        },

        playMark(player) {
            if (player === "X") {
                this.playTone({ type: "triangle", freqStart: 300, freqEnd: 145, duration: 0.09, gainPeak: 0.11 });
            } else {
                this.playTone({ type: "sine", freqStart: 420, freqEnd: 270, duration: 0.11, gainPeak: 0.1 });
            }
        },

        playVanish() {
            this.playTone({ type: "sine", freqStart: 360, freqEnd: 190, duration: 0.12, gainPeak: 0.05 });
        },

        playWin() {
            const notes = [523.25, 659.25, 783.99, 1046.5];
            notes.forEach((freq, idx) => {
                this.playTone({
                    type: "triangle",
                    freqStart: freq,
                    duration: 0.28,
                    gainPeak: 0.065,
                    delay: idx * 0.075,
                });
            });
        },

        playDraw() {
            this.playTone({ type: "sine", freqStart: 329.63, duration: 0.22, gainPeak: 0.06, delay: 0 });
            this.playTone({ type: "sine", freqStart: 261.63, duration: 0.28, gainPeak: 0.055, delay: 0.11 });
        },

        playClick() {
            this.playTone({ type: "sine", freqStart: 500, freqEnd: 380, duration: 0.05, gainPeak: 0.035 });
        },

        playHint() {
            this.playTone({ type: "sine", freqStart: 587.33, freqEnd: 783.99, duration: 0.14, gainPeak: 0.045 });
        },
    };

    /* ======================================================================
       Lightweight Canvas Confetti Celebration
       ====================================================================== */

    const ConfettiFX = {
        canvas: null,
        ctx: null,
        particles: [],
        rafId: null,

        init(canvas) {
            this.canvas = canvas;
            this.ctx = canvas.getContext("2d");
            this.resize();
            window.addEventListener("resize", () => this.resize());
        },

        resize() {
            if (!this.canvas) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            this.canvas.width = window.innerWidth * dpr;
            this.canvas.height = window.innerHeight * dpr;
            if (this.ctx) {
                this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        },

        burst(winner) {
            if (!this.ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                return;
            }

            const styles = getComputedStyle(document.documentElement);
            const xColor = styles.getPropertyValue("--color-x").trim() || "#d64531";
            const oColor = styles.getPropertyValue("--color-o").trim() || "#126e63";
            const amber = styles.getPropertyValue("--color-amber").trim() || "#b77718";
            const primary = winner === "X" ? xColor : oColor;
            const palette = [primary, primary, amber, "#f1efe9", "#847e72"];

            const originX = window.innerWidth / 2;
            const originY = window.innerHeight * 0.44;
            const count = 48;

            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = 3 + Math.random() * 6.5;
                this.particles.push({
                    x: originX,
                    y: originY,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - 3.2,
                    size: 4 + Math.random() * 5,
                    color: palette[i % palette.length],
                    rotation: Math.random() * Math.PI * 2,
                    vr: (Math.random() - 0.5) * 0.22,
                    life: 1,
                    decay: 0.012 + Math.random() * 0.01,
                    shape: i % 3 === 0 ? "circle" : "rect",
                });
            }

            if (!this.rafId) {
                this.loop();
            }
        },

        loop() {
            if (!this.ctx) return;
            this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

            this.particles = this.particles.filter((p) => p.life > 0.02);
            for (const p of this.particles) {
                p.x += p.vx;
                p.y += p.vy;
                p.vy += 0.19; // Gravity
                p.vx *= 0.99;
                p.rotation += p.vr;
                p.life -= p.decay;

                this.ctx.save();
                this.ctx.translate(p.x, p.y);
                this.ctx.rotate(p.rotation);
                this.ctx.globalAlpha = Math.max(0, p.life);
                this.ctx.fillStyle = p.color;

                if (p.shape === "circle") {
                    this.ctx.beginPath();
                    this.ctx.arc(0, 0, p.size * 0.48, 0, Math.PI * 2);
                    this.ctx.fill();
                } else {
                    this.ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
                }
                this.ctx.restore();
            }

            if (this.particles.length > 0) {
                this.rafId = requestAnimationFrame(() => this.loop());
            } else {
                this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
                this.rafId = null;
            }
        },

        clear() {
            this.particles = [];
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
            if (this.ctx) {
                this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
            }
        },
    };

    /* ======================================================================
       Game Rules & AI Solver (Classic Alpha-Beta + Infinite Depth-Limited)
       ====================================================================== */

    const Rules = {
        getWinner(board) {
            for (const pattern of WIN_PATTERNS) {
                const [a, b, c] = pattern;
                if (board[a] && board[a] === board[b] && board[b] === board[c]) {
                    return { winner: board[a], pattern };
                }
            }
            return null;
        },

        getEmptyCells(board) {
            const cells = [];
            for (let i = 0; i < 9; i++) {
                if (!board[i]) cells.push(i);
            }
            return cells;
        },

        applyMove(board, queues, index, player, rule) {
            const nextBoard = board.slice();
            const nextQueues = {
                X: queues.X.slice(),
                O: queues.O.slice(),
            };
            let removed = null;

            if (rule === "infinite" && nextQueues[player].length >= INFINITE_MAX_MARKS) {
                removed = nextQueues[player].shift();
                nextBoard[removed] = null;
            }

            nextBoard[index] = player;
            nextQueues[player].push(index);

            return { board: nextBoard, queues: nextQueues, removed };
        },
    };

    const GameAI = {
        opponent(player) {
            return player === "X" ? "O" : "X";
        },

        chooseMove(board, queues, player, rule, difficulty) {
            const empty = Rules.getEmptyCells(board);
            if (empty.length === 0) return null;

            // Always allow slight variety on an empty board
            if (empty.length === 9) {
                const openers = [4, 0, 2, 6, 8];
                if (difficulty === "easy") {
                    return empty[Math.floor(Math.random() * empty.length)];
                }
                return openers[Math.floor(Math.random() * openers.length)];
            }

            if (difficulty === "easy") {
                // Occasionally take a winning move so it feels responsive
                const winNow = this.findImmediateWin(board, queues, player, rule);
                if (winNow !== null && Math.random() < 0.35) return winNow;
                return empty[Math.floor(Math.random() * empty.length)];
            }

            if (difficulty === "medium") {
                const winNow = this.findImmediateWin(board, queues, player, rule);
                if (winNow !== null) return winNow;

                const blockNow = this.findImmediateWin(board, queues, this.opponent(player), rule);
                if (blockNow !== null && Math.random() < 0.78) return blockNow;

                if (Math.random() < 0.55) {
                    return this.findBestMove(board, queues, player, rule);
                }
                return empty[Math.floor(Math.random() * empty.length)];
            }

            return this.findBestMove(board, queues, player, rule);
        },

        findImmediateWin(board, queues, player, rule) {
            const empty = Rules.getEmptyCells(board);
            for (const idx of empty) {
                const next = Rules.applyMove(board, queues, idx, player, rule);
                if (Rules.getWinner(next.board)?.winner === player) {
                    return idx;
                }
            }
            return null;
        },

        findBestMove(board, queues, player, rule) {
            const empty = Rules.getEmptyCells(board);
            if (empty.length === 0) return null;
            if (empty.length === 9) return 4;

            if (rule === "classic") {
                let bestScore = -Infinity;
                let bestMoves = [];

                for (const idx of empty) {
                    const nextBoard = board.slice();
                    nextBoard[idx] = player;
                    const score = this.minimaxClassic(nextBoard, false, player, 0, -Infinity, Infinity);
                    if (score > bestScore) {
                        bestScore = score;
                        bestMoves = [idx];
                    } else if (score === bestScore) {
                        bestMoves.push(idx);
                    }
                }
                return this.pickPreferred(bestMoves);
            }

            // Infinite mode: depth-limited alpha-beta search
            const maxDepth = empty.length <= 4 ? 7 : 5;
            let bestScore = -Infinity;
            let bestMoves = [];

            for (const idx of empty) {
                const next = Rules.applyMove(board, queues, idx, player, "infinite");
                const score = this.minimaxInfinite(
                    next.board,
                    next.queues,
                    false,
                    player,
                    1,
                    maxDepth,
                    -Infinity,
                    Infinity
                );
                if (score > bestScore) {
                    bestScore = score;
                    bestMoves = [idx];
                } else if (score === bestScore) {
                    bestMoves.push(idx);
                }
            }
            return this.pickPreferred(bestMoves);
        },

        pickPreferred(moves) {
            if (moves.length === 1) return moves[0];
            if (moves.includes(4)) return 4;
            const corners = moves.filter((m) => m === 0 || m === 2 || m === 6 || m === 8);
            const pool = corners.length > 0 ? corners : moves;
            return pool[Math.floor(Math.random() * pool.length)];
        },

        minimaxClassic(board, isMaximizing, aiPlayer, depth, alpha, beta) {
            const result = Rules.getWinner(board);
            if (result) {
                return result.winner === aiPlayer ? 100 - depth : depth - 100;
            }

            const empty = Rules.getEmptyCells(board);
            if (empty.length === 0) return 0;

            const turnPlayer = isMaximizing ? aiPlayer : this.opponent(aiPlayer);

            if (isMaximizing) {
                let best = -Infinity;
                for (const idx of empty) {
                    board[idx] = turnPlayer;
                    const score = this.minimaxClassic(board, false, aiPlayer, depth + 1, alpha, beta);
                    board[idx] = null;
                    if (score > best) best = score;
                    if (best > alpha) alpha = best;
                    if (beta <= alpha) break;
                }
                return best;
            } else {
                let best = Infinity;
                for (const idx of empty) {
                    board[idx] = turnPlayer;
                    const score = this.minimaxClassic(board, true, aiPlayer, depth + 1, alpha, beta);
                    board[idx] = null;
                    if (score < best) best = score;
                    if (best < beta) beta = best;
                    if (beta <= alpha) break;
                }
                return best;
            }
        },

        evaluateInfinite(board, aiPlayer) {
            const opp = this.opponent(aiPlayer);
            let score = 0;

            for (const [a, b, c] of WIN_PATTERNS) {
                const line = [board[a], board[b], board[c]];
                const aiCount = line.filter((v) => v === aiPlayer).length;
                const oppCount = line.filter((v) => v === opp).length;

                if (aiCount === 2 && oppCount === 0) score += 12;
                else if (oppCount === 2 && aiCount === 0) score -= 12;
                else if (aiCount === 1 && oppCount === 0) score += 2;
                else if (oppCount === 1 && aiCount === 0) score -= 2;
            }

            if (board[4] === aiPlayer) score += 4;
            else if (board[4] === opp) score -= 4;

            return score;
        },

        minimaxInfinite(board, queues, isMaximizing, aiPlayer, depth, maxDepth, alpha, beta) {
            const result = Rules.getWinner(board);
            if (result) {
                return result.winner === aiPlayer ? 100 - depth : depth - 100;
            }
            if (depth >= maxDepth) {
                return this.evaluateInfinite(board, aiPlayer);
            }

            const empty = Rules.getEmptyCells(board);
            const turnPlayer = isMaximizing ? aiPlayer : this.opponent(aiPlayer);

            if (isMaximizing) {
                let best = -Infinity;
                for (const idx of empty) {
                    const next = Rules.applyMove(board, queues, idx, turnPlayer, "infinite");
                    const score = this.minimaxInfinite(
                        next.board,
                        next.queues,
                        false,
                        aiPlayer,
                        depth + 1,
                        maxDepth,
                        alpha,
                        beta
                    );
                    if (score > best) best = score;
                    if (best > alpha) alpha = best;
                    if (beta <= alpha) break;
                }
                return best;
            } else {
                let best = Infinity;
                for (const idx of empty) {
                    const next = Rules.applyMove(board, queues, idx, turnPlayer, "infinite");
                    const score = this.minimaxInfinite(
                        next.board,
                        next.queues,
                        true,
                        aiPlayer,
                        depth + 1,
                        maxDepth,
                        alpha,
                        beta
                    );
                    if (score < best) best = score;
                    if (best < beta) beta = best;
                    if (beta <= alpha) break;
                }
                return best;
            }
        },
    };

    /* ======================================================================
       DOM References
       ====================================================================== */

    const el = {
        html: document.documentElement,
        metaTheme: document.querySelector('meta[name="theme-color"]'),
        confettiCanvas: document.getElementById("confetti-canvas"),

        soundToggle: document.getElementById("sound-toggle"),
        themeToggle: document.getElementById("theme-toggle"),
        settingsOpenBtn: document.getElementById("settings-open-btn"),

        modeButtons: document.querySelectorAll("[data-mode]"),
        ruleButtons: document.querySelectorAll("[data-rule]"),
        difficultyRow: document.getElementById("difficulty-row"),
        diffButtons: document.querySelectorAll("[data-difficulty]"),

        scoreCardX: document.getElementById("score-card-x"),
        scoreCardO: document.getElementById("score-card-o"),
        scoreCardDraw: document.getElementById("score-card-draw"),
        labelX: document.getElementById("label-x"),
        labelO: document.getElementById("label-o"),
        scoreX: document.getElementById("score-x"),
        scoreO: document.getElementById("score-o"),
        scoreDraw: document.getElementById("score-draw"),

        statusDot: document.getElementById("status-dot"),
        statusText: document.getElementById("status-text"),
        streakTag: document.getElementById("streak-tag"),

        board: document.getElementById("board"),
        cells: Array.from(document.querySelectorAll(".cell")),
        winLineSvg: document.getElementById("win-line-svg"),
        winLine: document.getElementById("win-line"),
        ruleNote: document.getElementById("rule-note"),

        undoBtn: document.getElementById("undo-btn"),
        hintBtn: document.getElementById("hint-btn"),
        newRoundBtn: document.getElementById("new-round-btn"),
        newRoundLabel: document.getElementById("new-round-label"),

        settingsDialog: document.getElementById("settings-dialog"),
        settingsCloseBtn: document.getElementById("settings-close-btn"),
        settingsForm: document.getElementById("settings-form"),
        inputNameX: document.getElementById("input-name-x"),
        inputNameO: document.getElementById("input-name-o"),
        selectFirstTurn: document.getElementById("select-first-turn"),
        resetStatsBtn: document.getElementById("reset-stats-btn"),

        toast: document.getElementById("toast"),
    };

    /* ======================================================================
       Game State & Controller
       ====================================================================== */

    const loaded = Storage.load();
    const state = {
        settings: loaded.settings,
        stats: loaded.stats,

        board: Array(9).fill(null),
        queues: { X: [], O: [] },
        turn: "X",
        roundStarter: loaded.settings.firstTurnRule === "O" ? "O" : "X",
        moveCount: 0,
        status: "playing", // "playing" | "win" | "draw"
        winner: null,
        winPattern: null,
        history: [],
        hintIndex: null,
        isThinking: false,
        aiTimerId: null,
        toastTimerId: null,
    };

    const SVG_NS = "http://www.w3.org/2000/svg";

    function createMarkSvg(player) {
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("aria-hidden", "true");
        svg.classList.add("mark-svg", player === "X" ? "mark-x" : "mark-o");

        if (player === "X") {
            const l1 = document.createElementNS(SVG_NS, "line");
            l1.setAttribute("x1", "22");
            l1.setAttribute("y1", "22");
            l1.setAttribute("x2", "78");
            l1.setAttribute("y2", "78");
            const l2 = document.createElementNS(SVG_NS, "line");
            l2.setAttribute("x1", "78");
            l2.setAttribute("y1", "22");
            l2.setAttribute("x2", "22");
            l2.setAttribute("y2", "78");
            svg.append(l1, l2);
        } else {
            const circle = document.createElementNS(SVG_NS, "circle");
            circle.setAttribute("cx", "50");
            circle.setAttribute("cy", "50");
            circle.setAttribute("r", "28");
            svg.appendChild(circle);
        }
        return svg;
    }

    function getPlayerName(player) {
        const customX = state.settings.nameX.trim();
        const customO = state.settings.nameO.trim();
        if (player === "X") {
            if (customX) return customX;
            return state.settings.mode === "ai" ? "You" : "Player X";
        }
        if (state.settings.mode === "ai") return "AI";
        return customO || "Player O";
    }

    function showToast(message) {
        clearTimeout(state.toastTimerId);
        el.toast.textContent = message;
        el.toast.classList.add("is-visible");
        state.toastTimerId = setTimeout(() => {
            el.toast.classList.remove("is-visible");
        }, 2100);
    }

    function applyTheme(theme) {
        state.settings.theme = theme;
        el.html.setAttribute("data-theme", theme);
        const isDark = theme === "dark";
        el.themeToggle.setAttribute("aria-pressed", String(isDark));
        el.themeToggle.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
        if (el.metaTheme) {
            el.metaTheme.setAttribute("content", isDark ? "#131619" : "#F4F1EA");
        }
    }

    function applySoundState(muted) {
        state.settings.muted = muted;
        AudioEngine.muted = muted;
        el.soundToggle.setAttribute("aria-pressed", String(muted));
        el.soundToggle.setAttribute("aria-label", muted ? "Unmute sound effects" : "Mute sound effects");
    }

    function persist() {
        Storage.save(state.settings, state.stats);
    }

    function cancelAITimer() {
        if (state.aiTimerId !== null) {
            clearTimeout(state.aiTimerId);
            state.aiTimerId = null;
        }
        state.isThinking = false;
    }

    function updateWinLineGeometry() {
        if (state.status !== "win" || !state.winPattern) {
            el.winLine.classList.remove("is-visible", "line-x", "line-o");
            return;
        }

        const svgRect = el.winLineSvg.getBoundingClientRect();
        if (svgRect.width === 0 || svgRect.height === 0) return;

        const firstCell = el.cells[state.winPattern[0]].getBoundingClientRect();
        const lastCell = el.cells[state.winPattern[2]].getBoundingClientRect();

        const scaleX = 300 / svgRect.width;
        const scaleY = 300 / svgRect.height;

        const cx1 = (firstCell.left + firstCell.width / 2 - svgRect.left) * scaleX;
        const cy1 = (firstCell.top + firstCell.height / 2 - svgRect.top) * scaleY;
        const cx2 = (lastCell.left + lastCell.width / 2 - svgRect.left) * scaleX;
        const cy2 = (lastCell.top + lastCell.height / 2 - svgRect.top) * scaleY;

        // Extend slightly beyond cell centers for a confident strike-through feel
        const dx = cx2 - cx1;
        const dy = cy2 - cy1;
        const baseLen = Math.hypot(dx, dy) || 1;
        const extend = 18;
        const ux = dx / baseLen;
        const uy = dy / baseLen;

        const x1 = cx1 - ux * extend;
        const y1 = cy1 - uy * extend;
        const x2 = cx2 + ux * extend;
        const y2 = cy2 + uy * extend;
        const totalLen = baseLen + extend * 2;

        el.winLine.setAttribute("x1", x1.toFixed(1));
        el.winLine.setAttribute("y1", y1.toFixed(1));
        el.winLine.setAttribute("x2", x2.toFixed(1));
        el.winLine.setAttribute("y2", y2.toFixed(1));
        el.winLine.style.strokeDasharray = `${totalLen}`;
        el.winLine.style.strokeDashoffset = `${totalLen}`;

        // Restart CSS draw animation cleanly
        el.winLine.classList.remove("is-visible", "line-x", "line-o");
        void el.winLine.getBoundingClientRect();
        el.winLine.classList.add(state.winner === "X" ? "line-x" : "line-o", "is-visible");
    }

    function updateCellDOM(index, player, animate = true) {
        const cell = el.cells[index];
        cell.querySelectorAll(".mark-svg:not(.is-removing)").forEach((n) => n.remove());
        cell.classList.toggle("is-filled", Boolean(player));
        cell.classList.toggle("no-anim", !animate);

        if (player) {
            cell.appendChild(createMarkSvg(player));
        }
    }

    function renderAll({ animateWinLine = false, skipMarkAnim = false } = {}) {
        const { settings, stats } = state;

        // Header / mode toggles
        el.modeButtons.forEach((btn) => {
            const active = btn.dataset.mode === settings.mode;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
        });

        el.ruleButtons.forEach((btn) => {
            const active = btn.dataset.rule === settings.rule;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
        });

        el.difficultyRow.classList.toggle("hide", settings.mode !== "ai");
        el.diffButtons.forEach((btn) => {
            const active = btn.dataset.difficulty === settings.difficulty;
            btn.classList.toggle("is-active", active);
            btn.setAttribute("aria-pressed", String(active));
        });

        // Rule note
        el.ruleNote.classList.toggle("hide", settings.rule !== "infinite");

        // Scoreboard
        el.labelX.textContent = getPlayerName("X");
        el.labelO.textContent = getPlayerName("O");
        el.scoreX.textContent = stats.X;
        el.scoreO.textContent = stats.O;
        el.scoreDraw.textContent = settings.rule === "infinite" && stats.draw === 0 ? "—" : stats.draw;
        el.scoreCardDraw.classList.toggle("is-muted-stat", settings.rule === "infinite");

        el.scoreCardX.classList.toggle("is-active", state.status === "playing" && state.turn === "X");
        el.scoreCardO.classList.toggle("is-active", state.status === "playing" && state.turn === "O");

        // Status line
        el.statusDot.classList.remove("is-o", "is-draw", "is-win", "is-thinking");
        if (state.status === "win") {
            el.statusDot.classList.add("is-win");
            const winName = getPlayerName(state.winner);
            el.statusText.textContent =
                settings.mode === "ai" && state.winner === "X"
                    ? `${winName} win!`
                    : `${winName} wins!`;
        } else if (state.status === "draw") {
            el.statusDot.classList.add("is-draw");
            el.statusText.textContent = "It's a draw — well played!";
        } else if (state.isThinking) {
            el.statusDot.classList.add("is-o", "is-thinking");
            el.statusText.textContent = "AI is thinking…";
        } else {
            if (state.turn === "O") el.statusDot.classList.add("is-o");
            const activeName = getPlayerName(state.turn);
            el.statusText.textContent =
                settings.mode === "ai" && state.turn === "X"
                    ? `${activeName === "You" ? "Your" : `${activeName}'s`} turn (${state.turn})`
                    : `${activeName}'s turn (${state.turn})`;
        }

        // Streak badge
        if (stats.streakPlayer && stats.streakCount >= 2) {
            el.streakTag.classList.remove("hide");
            el.streakTag.textContent = `${stats.streakPlayer} ×${stats.streakCount} streak`;
        } else {
            el.streakTag.classList.add("hide");
        }

        // Board attributes & cells
        const expiringIndex =
            settings.rule === "infinite" &&
            state.status === "playing" &&
            state.queues[state.turn].length >= INFINITE_MAX_MARKS
                ? state.queues[state.turn][0]
                : null;

        el.board.setAttribute("data-turn", state.status === "playing" && !state.isThinking ? state.turn : "");
        el.board.classList.toggle("is-finished", state.status !== "playing");

        const aiTurn = settings.mode === "ai" && state.turn === "O";

        el.cells.forEach((cell, idx) => {
            const val = state.board[idx];
            const row = Math.floor(idx / 3) + 1;
            const col = (idx % 3) + 1;

            const currentMark = cell.querySelector(".mark-svg:not(.is-removing)");
            const currentVal = currentMark ? (currentMark.classList.contains("mark-x") ? "X" : "O") : null;
            if (currentVal !== val || (skipMarkAnim && val)) {
                updateCellDOM(idx, val, !skipMarkAnim);
            }
            cell.classList.toggle("is-filled", Boolean(val));

            const isWinCell = state.status === "win" && state.winPattern?.includes(idx);
            cell.classList.toggle("is-win-cell", Boolean(isWinCell));
            cell.classList.toggle("is-win-x", Boolean(isWinCell && state.winner === "X"));
            cell.classList.toggle("is-win-o", Boolean(isWinCell && state.winner === "O"));
            cell.classList.toggle("is-expiring", expiringIndex === idx);
            cell.classList.toggle("is-hint", state.hintIndex === idx && !val && state.status === "playing");

            cell.disabled = Boolean(val) || state.status !== "playing" || state.isThinking || aiTurn;

            let label = `Row ${row}, Column ${col}, ${val ? val : "empty"}`;
            if (expiringIndex === idx) label += ", will vanish next turn";
            if (isWinCell) label += ", winning square";
            cell.setAttribute("aria-label", label);
        });

        // Action buttons
        el.undoBtn.disabled = state.status !== "playing" || state.history.length === 0;
        el.hintBtn.disabled = state.status !== "playing" || state.isThinking || aiTurn;

        el.newRoundBtn.classList.remove("is-celebrate", "is-celebrate-o");
        if (state.status !== "playing") {
            el.newRoundLabel.textContent = "Play Again";
            if (state.status === "win") {
                el.newRoundBtn.classList.add(state.winner === "X" ? "is-celebrate" : "is-celebrate-o");
            }
        } else {
            el.newRoundLabel.textContent = "Restart";
        }

        if (animateWinLine) {
            requestAnimationFrame(() => updateWinLineGeometry());
        } else if (state.status !== "win") {
            el.winLine.classList.remove("is-visible", "line-x", "line-o");
        }
    }

    function snapshotState() {
        return {
            board: state.board.slice(),
            queues: {
                X: state.queues.X.slice(),
                O: state.queues.O.slice(),
            },
            turn: state.turn,
            moveCount: state.moveCount,
        };
    }

    function makeMove(index, { isAI = false } = {}) {
        if (state.status !== "playing") return;
        if (state.board[index]) return;
        if (!isAI && state.isThinking) return;

        // Clear any visible hint
        state.hintIndex = null;

        // Record undo snapshot only before human moves (so Undo steps neatly back to player's turn)
        if (!isAI) {
            state.history.push(snapshotState());
        }

        const player = state.turn;
        const result = Rules.applyMove(state.board, state.queues, index, player, state.settings.rule);

        if (result.removed !== null) {
            const oldSvg = el.cells[result.removed].querySelector(".mark-svg:not(.is-removing)");
            if (oldSvg) {
                oldSvg.classList.add("is-removing");
                setTimeout(() => oldSvg.remove(), 220);
            }
            AudioEngine.playVanish();
        }

        state.board = result.board;
        state.queues = result.queues;
        state.moveCount += 1;

        AudioEngine.playMark(player);

        // Evaluate win / draw
        const winInfo = Rules.getWinner(state.board);
        if (winInfo) {
            state.status = "win";
            state.winner = winInfo.winner;
            state.winPattern = winInfo.pattern;
            state.isThinking = false;

            state.stats[winInfo.winner] += 1;
            if (state.stats.streakPlayer === winInfo.winner) {
                state.stats.streakCount += 1;
            } else {
                state.stats.streakPlayer = winInfo.winner;
                state.stats.streakCount = 1;
            }
            persist();

            const card = winInfo.winner === "X" ? el.scoreCardX : el.scoreCardO;
            card.classList.remove("is-winner");
            void card.offsetWidth;
            card.classList.add("is-winner");

            renderAll({ animateWinLine: true });
            AudioEngine.playWin();
            ConfettiFX.burst(winInfo.winner);
            return;
        }

        if (state.settings.rule === "classic" && state.moveCount === 9) {
            state.status = "draw";
            state.isThinking = false;
            state.stats.draw += 1;
            state.stats.streakPlayer = null;
            state.stats.streakCount = 0;
            persist();

            renderAll();
            AudioEngine.playDraw();
            return;
        }

        // Advance turn
        state.turn = GameAI.opponent(player);
        renderAll();

        // Trigger AI turn if needed
        if (state.settings.mode === "ai" && state.turn === "O") {
            scheduleAIMove();
        }
    }

    function scheduleAIMove() {
        cancelAITimer();
        state.isThinking = true;
        renderAll();

        const delay = state.moveCount === 0 ? 360 : 340 + Math.floor(Math.random() * 200);
        state.aiTimerId = setTimeout(() => {
            state.aiTimerId = null;
            state.isThinking = false;
            if (state.status !== "playing" || state.turn !== "O") return;

            const move = GameAI.chooseMove(
                state.board,
                state.queues,
                "O",
                state.settings.rule,
                state.settings.difficulty
            );
            if (move !== null) {
                makeMove(move, { isAI: true });
            }
        }, delay);
    }

    function startNewRound({ advanceStarter = false, silent = false } = {}) {
        cancelAITimer();
        ConfettiFX.clear();

        if (advanceStarter) {
            if (state.settings.firstTurnRule === "alternate") {
                state.roundStarter = GameAI.opponent(state.roundStarter);
            } else {
                state.roundStarter = state.settings.firstTurnRule;
            }
        } else if (state.settings.firstTurnRule !== "alternate") {
            state.roundStarter = state.settings.firstTurnRule;
        }

        state.board = Array(9).fill(null);
        state.queues = { X: [], O: [] };
        state.turn = state.roundStarter;
        state.moveCount = 0;
        state.status = "playing";
        state.winner = null;
        state.winPattern = null;
        state.history = [];
        state.hintIndex = null;

        el.winLine.classList.remove("is-visible", "line-x", "line-o");
        renderAll();

        if (!silent) AudioEngine.playClick();

        if (state.settings.mode === "ai" && state.turn === "O") {
            scheduleAIMove();
        }
    }

    function undoMove() {
        if (state.status !== "playing" || state.history.length === 0) return;
        cancelAITimer();

        const prev = state.history.pop();
        state.board = prev.board;
        state.queues = prev.queues;
        state.turn = prev.turn;
        state.moveCount = prev.moveCount;
        state.hintIndex = null;

        AudioEngine.playClick();
        renderAll({ skipMarkAnim: true });
        showToast("Move undone");
    }

    function showHint() {
        if (state.status !== "playing" || state.isThinking) return;
        if (state.settings.mode === "ai" && state.turn === "O") return;

        const best = GameAI.findBestMove(
            state.board,
            state.queues,
            state.turn,
            state.settings.rule
        );
        if (best === null) return;

        state.hintIndex = best;
        AudioEngine.playHint();
        renderAll();
        const row = Math.floor(best / 3) + 1;
        const col = (best % 3) + 1;
        showToast(`Best move: Row ${row}, Col ${col}`);
    }

    /* ======================================================================
       Event Wiring
       ====================================================================== */

    // Cell clicks & arrow key grid navigation
    el.cells.forEach((cell, idx) => {
        cell.addEventListener("click", () => makeMove(idx));

        cell.addEventListener("keydown", (e) => {
            const moves = {
                ArrowRight: (idx + 1) % 9,
                ArrowLeft: (idx + 8) % 9,
                ArrowDown: (idx + 3) % 9,
                ArrowUp: (idx + 6) % 9,
            };
            if (e.key in moves) {
                e.preventDefault();
                el.cells[moves[e.key]].focus();
            }
        });
    });

    // Mode switch
    el.modeButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const nextMode = btn.dataset.mode;
            if (state.settings.mode === nextMode) return;
            state.settings.mode = nextMode;
            persist();
            startNewRound({ silent: false });
            showToast(nextMode === "ai" ? "Playing vs AI" : "2-Player local mode");
        });
    });

    // Rule switch
    el.ruleButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const nextRule = btn.dataset.rule;
            if (state.settings.rule === nextRule) return;
            state.settings.rule = nextRule;
            persist();
            startNewRound({ silent: false });
            showToast(nextRule === "infinite" ? "Infinite mode — max 3 marks each" : "Classic 3×3 mode");
        });
    });

    // Difficulty switch
    el.diffButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const nextDiff = btn.dataset.difficulty;
            if (state.settings.difficulty === nextDiff) return;
            state.settings.difficulty = nextDiff;
            persist();
            startNewRound({ silent: false });
            const label = nextDiff.charAt(0).toUpperCase() + nextDiff.slice(1);
            showToast(`AI difficulty: ${label}`);
        });
    });

    // Actions
    el.undoBtn.addEventListener("click", undoMove);
    el.hintBtn.addEventListener("click", showHint);
    el.newRoundBtn.addEventListener("click", () => {
        const roundFinished = state.status !== "playing";
        startNewRound({ advanceStarter: roundFinished });
    });

    // Sound & Theme
    el.soundToggle.addEventListener("click", () => {
        applySoundState(!state.settings.muted);
        persist();
        if (!state.settings.muted) AudioEngine.playClick();
    });

    el.themeToggle.addEventListener("click", () => {
        const nextTheme = state.settings.theme === "dark" ? "light" : "dark";
        applyTheme(nextTheme);
        persist();
        AudioEngine.playClick();
    });

    // Settings Dialog
    el.settingsOpenBtn.addEventListener("click", () => {
        el.inputNameX.value = state.settings.nameX;
        el.inputNameO.value = state.settings.nameO;
        el.selectFirstTurn.value = state.settings.firstTurnRule;
        if (typeof el.settingsDialog.showModal === "function") {
            el.settingsDialog.showModal();
        } else {
            el.settingsDialog.setAttribute("open", "");
        }
    });

    function closeSettings() {
        if (typeof el.settingsDialog.close === "function") {
            el.settingsDialog.close();
        } else {
            el.settingsDialog.removeAttribute("open");
        }
    }

    el.settingsCloseBtn.addEventListener("click", closeSettings);
    el.settingsDialog.addEventListener("click", (e) => {
        if (e.target === el.settingsDialog) closeSettings();
    });

    el.settingsForm.addEventListener("submit", (e) => {
        e.preventDefault();
        state.settings.nameX = el.inputNameX.value.trim().slice(0, 16);
        state.settings.nameO = el.inputNameO.value.trim().slice(0, 16);
        const prevRule = state.settings.firstTurnRule;
        state.settings.firstTurnRule = el.selectFirstTurn.value;
        persist();
        closeSettings();

        if (prevRule !== state.settings.firstTurnRule && state.moveCount === 0 && state.status === "playing") {
            startNewRound({ silent: true });
        } else {
            renderAll();
        }
        AudioEngine.playClick();
        showToast("Settings saved");
    });

    el.resetStatsBtn.addEventListener("click", () => {
        state.stats = { ...DEFAULT_STATS };
        persist();
        renderAll();
        AudioEngine.playClick();
        showToast("Scores reset");
    });

    // Global keyboard shortcuts
    window.addEventListener("keydown", (e) => {
        if (el.settingsDialog.open) return;
        const tag = e.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

        const key = e.key.toLowerCase();

        // 1-9 direct placement
        if (key >= "1" && key <= "9" && !e.metaKey && !e.ctrlKey && !e.altKey) {
            const idx = Number(key) - 1;
            const aiTurn = state.settings.mode === "ai" && state.turn === "O";
            if (!aiTurn && state.status === "playing" && !state.board[idx]) {
                makeMove(idx);
            }
            return;
        }

        if ((key === "z" && (e.ctrlKey || e.metaKey)) || (key === "u" && !e.ctrlKey && !e.metaKey)) {
            e.preventDefault();
            undoMove();
        } else if (key === "h" && !e.ctrlKey && !e.metaKey) {
            showHint();
        } else if (key === "r" && !e.ctrlKey && !e.metaKey) {
            startNewRound({ advanceStarter: state.status !== "playing" });
        } else if (key === "m" && !e.ctrlKey && !e.metaKey) {
            applySoundState(!state.settings.muted);
            persist();
            showToast(state.settings.muted ? "Sound muted" : "Sound enabled");
        } else if (key === "t" && !e.ctrlKey && !e.metaKey) {
            applyTheme(state.settings.theme === "dark" ? "light" : "dark");
            persist();
        }
    });

    // Keep SVG win line locked to board on viewport resize
    window.addEventListener("resize", () => {
        if (state.status === "win") {
            updateWinLineGeometry();
        }
    });

    /* ======================================================================
       Bootstrap
       ====================================================================== */

    ConfettiFX.init(el.confettiCanvas);
    applyTheme(state.settings.theme);
    applySoundState(state.settings.muted);
    renderAll();

    if (state.settings.mode === "ai" && state.turn === "O") {
        scheduleAIMove();
    }
})();