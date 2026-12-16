document.addEventListener('DOMContentLoaded', () => {
    // Элементы DOM
    const circle = document.getElementById('circle');
    const phaseText = document.getElementById('phaseText');
    const timeDisplay = document.getElementById('timeDisplay');
    const repCounter = document.getElementById('repCounter');
    const progressBar = document.getElementById('progressBar');

    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const resetBtn = document.getElementById('resetBtn');
    

     // Элементы статистики
    const personalTodayEl = document.getElementById('personalToday');
    const personalTotalEl = document.getElementById('personalTotal');
    const communityTodayEl = document.getElementById('communityToday');
    const communityMonthEl = document.getElementById('communityMonth');
    const globalSqueezesEl = document.getElementById('globalSqueezes');
    const dailyHistoryList = document.getElementById('dailyHistoryList');
    const monthlyHistoryList = document.getElementById('monthlyHistoryList');




    const API_BASE = 'https://petrik.t40.ru/api/kegel';
    



    const soundToggle = document.getElementById('soundToggle');
    const vibrateToggle = document.getElementById('vibrateToggle');

    const presetBtns = document.querySelectorAll('.preset-btn');
    const customSettings = document.getElementById('customSettings');
    const customSqueezeInput = document.getElementById('customSqueeze');
    const customRelaxInput = document.getElementById('customRelax');
    const customRepsInput = document.getElementById('customReps');
   

    // Состояние приложения
    let config = {
        squeeze: 3,
        relax: 3,
        reps: 10,
        sound: true,
        vibrate: true,
        presetIndex: 0
    };

    let state = {
        isRunning: false,
        isPaused: false,
        phase: 'idle', // 'idle', 'prep', 'squeeze', 'relax', 'done'
        timeLeft: 0,
        currentRep: 0,
        timerId: null
    };

    let audioCtx = null;
    let wakeLock = null;

    // Загрузка настроек из localStorage
    function loadSettings() {
        const saved = localStorage.getItem('kegelTimerConfig');
        if (saved) {
            config = { ...config, ...JSON.parse(saved) };
        }
        updateTogglesUI();
        applyPresetUI(config.presetIndex);
    }

     // 1. Личная статистика в localStorage
    function getTodayStr() {
        return new Date().toISOString().split('T')[0];
    }

    function updatePersonalStats(addCount = 0) {
        const today = getTodayStr();
        const saved = JSON.parse(localStorage.getItem('kegelPersonalStats')) || {
            total: 0,
            todayCount: 0,
            lastDate: today
        };

        if (saved.lastDate !== today) {
            saved.todayCount = 0;
            saved.lastDate = today;
        }

        if (addCount > 0) {
            saved.total += addCount;
            saved.todayCount += addCount;
            localStorage.setItem('kegelPersonalStats', JSON.stringify(saved));
        }

        if (personalTodayEl) personalTodayEl.textContent = saved.todayCount.toLocaleString('ru-RU');
        if (personalTotalEl) personalTotalEl.textContent = saved.total.toLocaleString('ru-RU');
    }

    // 2. Загрузка подробной статистики сообщества с сервера
    async function fetchDetailedStats() {
        try {
            const response = await fetch(`${API_BASE}/stats`);
            const data = await response.json();

            if (globalSqueezesEl && data.total !== undefined) {
                globalSqueezesEl.textContent = data.total.toLocaleString('ru-RU');
            }
            if (communityTodayEl && data.today !== undefined) {
                communityTodayEl.textContent = data.today.toLocaleString('ru-RU');
            }
            if (communityMonthEl && data.current_month !== undefined) {
                communityMonthEl.textContent = data.current_month.toLocaleString('ru-RU');
            }

            // Отрисовка списка по дням
            if (dailyHistoryList && Array.isArray(data.last_days)) {
                if (data.last_days.length === 0) {
                    dailyHistoryList.innerHTML = '<li>Пока нет данных</li>';
                } else {
                    dailyHistoryList.innerHTML = data.last_days.map(item => {
                        const formattedDate = item.date.split('-').reverse().join('.');
                        return `<li><span>${formattedDate}</span><strong>${item.squeezes.toLocaleString('ru-RU')}</strong></li>`;
                    }).join('');
                }
            }

            // Отрисовка списка по месяцам
            if (monthlyHistoryList && Array.isArray(data.by_months)) {
                if (data.by_months.length === 0) {
                    monthlyHistoryList.innerHTML = '<li>Пока нет данных</li>';
                } else {
                    monthlyHistoryList.innerHTML = data.by_months.map(item => {
                        return `<li><span>${item.month}</span><strong>${item.squeezes.toLocaleString('ru-RU')}</strong></li>`;
                    }).join('');
                }
            }
        } catch (error) {
            if (globalSqueezesEl) globalSqueezesEl.textContent = '—';
        }
    }

    // 3. Отправка +1 сжатия на сервер и обновление цифр
    async function addGlobalSqueeze(count = 1) {
        try {
            const response = await fetch(`${API_BASE}/increment?amount=${count}`, {
                method: 'POST'
            });
            if (response.ok) {
                // После успешной записи сразу подтягиваем свежие цифры за день/месяц/всего
                fetchDetailedStats();
            }
        } catch (error) {
            console.error('Ошибка обновления счетчика:', error);
        }
    }

    // Web Audio API: генерация мягких звуков без внешних файлов
    function initAudio() {
        if (!audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            audioCtx = new AudioContext();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    }

    function playTone(type) {
        if (!config.sound) return;
        initAudio();

        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        const now = audioCtx.currentTime;

        if (type === 'squeeze') {
            // Восходящий мягкий тон
            osc.type = 'sine';
            osc.frequency.setValueAtTime(330, now);
            osc.frequency.exponentialRampToValueAtTime(520, now + 0.3);
            gainNode.gain.setValueAtTime(0.2, now);
            gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
            osc.start(now);
            osc.stop(now + 0.4);
        } else if (type === 'relax') {
            // Нисходящий спокойный тон
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.exponentialRampToValueAtTime(260, now + 0.4);
            gainNode.gain.setValueAtTime(0.2, now);
            gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
            osc.start(now);
            osc.stop(now + 0.5);
        } else if (type === 'tick') {
            // Короткий клик для подготовки
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(600, now);
            gainNode.gain.setValueAtTime(0.08, now);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
            osc.start(now);
            osc.stop(now + 0.1);
        } else if (type === 'done') {
            // Аккорд завершения
            osc.type = 'sine';
            osc.frequency.setValueAtTime(523.25, now); // C5
            osc.frequency.setValueAtTime(659.25, now + 0.15); // E5
            osc.frequency.setValueAtTime(783.99, now + 0.3); // G5
            gainNode.gain.setValueAtTime(0.2, now);
            gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
            osc.start(now);
            osc.stop(now + 0.8);
        }
    }

    // Вибрация
    function triggerVibration(pattern) {
        if (config.vibrate && 'vibrate' in navigator) {
            navigator.vibrate(pattern);
        }
    }

    // Wake Lock API (чтобы экран не гас)
    async function requestWakeLock() {
        if ('wakeLock' in navigator) {
            try {
                wakeLock = await navigator.wakeLock.request('screen');
            } catch (err) {
                console.log('Wake Lock недоступен:', err);
            }
        }
    }

    function releaseWakeLock() {
        if (wakeLock) {
            wakeLock.release().then(() => {
                wakeLock = null;
            });
        }
    }

    // Переключатели звука и вибрации
    function updateTogglesUI() {
        soundToggle.classList.toggle('muted', !config.sound);
        vibrateToggle.classList.toggle('muted', !config.vibrate);
    }

    soundToggle.addEventListener('click', () => {
        config.sound = !config.sound;
        if (config.sound) initAudio();
        updateTogglesUI();
        saveSettings();
    });

    vibrateToggle.addEventListener('click', () => {
        config.vibrate = !config.vibrate;
        if (config.vibrate) triggerVibration(50);
        updateTogglesUI();
        saveSettings();
    });

    // Выбор пресета
    function applyPresetUI(index) {
        presetBtns.forEach((btn, i) => {
            btn.classList.toggle('active', i === index);
        });

        const selectedBtn = presetBtns[index];
        if (selectedBtn.dataset.mode === 'custom') {
            customSettings.classList.remove('hidden');
            config.squeeze = parseInt(customSqueezeInput.value) || 4;
            config.relax = parseInt(customRelaxInput.value) || 4;
            config.reps = parseInt(customRepsInput.value) || 12;
        } else {
            customSettings.classList.add('hidden');
            config.squeeze = parseInt(selectedBtn.dataset.squeeze);
            config.relax = parseInt(selectedBtn.dataset.relax);
            config.reps = parseInt(selectedBtn.dataset.reps);
        }
        resetTimer();
    }

    presetBtns.forEach((btn, index) => {
        btn.addEventListener('click', () => {
            config.presetIndex = index;
            applyPresetUI(index);
            saveSettings();
        });
    });

    [customSqueezeInput, customRelaxInput, customRepsInput].forEach(input => {
        input.addEventListener('change', () => {
            if (presetBtns[config.presetIndex].dataset.mode === 'custom') {
                applyPresetUI(config.presetIndex);
                saveSettings();
            }
        });
    });

    // Обновление интерфейса таймера
    function updateUI() {
        timeDisplay.textContent = String(state.timeLeft).padStart(2, '0');
        repCounter.textContent = `Повторение: ${state.currentRep} из ${config.reps}`;

        const progressPercent = (state.currentRep / config.reps) * 100;
        progressBar.style.width = `${progressPercent}%`;

        circle.className = 'circle ' + state.phase;

        switch (state.phase) {
            case 'idle':
                phaseText.textContent = 'Готовы?';
                break;
            case 'prep':
                phaseText.textContent = 'Приготовьтесь';
                break;
            case 'squeeze':
                phaseText.textContent = 'Сжать';
                break;
            case 'relax':
                phaseText.textContent = 'Расслабить';
                break;
            case 'done':
                phaseText.textContent = 'Готово!';
                break;
        }
    }

    // Логика смены фаз
    function nextPhase() {
        if (state.phase === 'prep') {
            state.currentRep = 1;
            state.phase = 'squeeze';
            state.timeLeft = config.squeeze;
            playTone('squeeze');
            triggerVibration([150]);
        } else if (state.phase === 'squeeze') {
            addGlobalSqueeze(1); // <-- Отправляем +1 сжатие в базу
            updatePersonalStats(1);
            state.phase = 'relax';
            state.timeLeft = config.relax;
            playTone('relax');
            triggerVibration([80, 50, 80]);
        } else if (state.phase === 'relax') {
            if (state.currentRep < config.reps) {
                state.currentRep++;
                state.phase = 'squeeze';
                state.timeLeft = config.squeeze;
                playTone('squeeze');
                triggerVibration([150]);
            } else {
                finishWorkout();
                return;
            }
        }
        updateUI();
    }

    function tick() {
        if (state.timeLeft > 1) {
            state.timeLeft--;
            if (state.phase === 'prep') playTone('tick');
            updateUI();
        } else {
            nextPhase();
        }
    }

    // Управление кнопками
    function startTimer() {
        initAudio();
        requestWakeLock();

        if (!state.isRunning) {
            state.isRunning = true;
            state.isPaused = false;
            state.phase = 'prep';
            state.timeLeft = 3;
            state.currentRep = 0;
            playTone('tick');
            updateUI();
        } else if (state.isPaused) {
            state.isPaused = false;
        }

        startBtn.disabled = true;
        pauseBtn.disabled = false;
        state.timerId = setInterval(tick, 1000);
    }

    function pauseTimer() {
        if (!state.isRunning || state.isPaused) return;
        state.isPaused = true;
        clearInterval(state.timerId);
        releaseWakeLock();

        startBtn.disabled = false;
        startBtn.textContent = 'Продолжить';
        pauseBtn.disabled = true;
    }

    function resetTimer() {
        clearInterval(state.timerId);
        releaseWakeLock();

        state.isRunning = false;
        state.isPaused = false;
        state.phase = 'idle';
        state.timeLeft = config.squeeze;
        state.currentRep = 0;
        startBtn.disabled = false;
        startBtn.textContent = 'Старт';
        pauseBtn.disabled = true;
        updateUI();
        }
        function finishWorkout() {
        clearInterval(state.timerId);
        releaseWakeLock();
        state.isRunning = false;
        state.phase = 'done';
        state.timeLeft = 0;
        playTone('done');
        triggerVibration([200, 100, 200]);
        startBtn.disabled = false;
        startBtn.textContent = 'Начать заново';
        pauseBtn.disabled = true;
        updateUI();
        }
        startBtn.addEventListener('click', startTimer);
        pauseBtn.addEventListener('click', pauseTimer);
        resetBtn.addEventListener('click', resetTimer);
        // Инициализация при загрузке
        loadSettings();
        fetchGlobalSqueezes();
        updatePersonalStats(0);

        });