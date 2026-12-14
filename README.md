# KegelTimer — Онлайн-тренажер упражнений Кегеля

Браузерный таймер для тренировки мышц тазового дна с визуальными, звуковыми и вибро-сигналами, сохранением настроек в браузере и общим счетчиком выполненных сжатий в реальном времени.

* **Боевой сайт (Frontend):** `https://t40.ru` (хостинг: GitHub Pages)
* **API счетчика (Backend):** `https://t40.ru` (хостинг: собственный VPS)

---

## 🏗 Архитектура проекта

Проект разделен на две независимые части:
1. **Frontend (Статика):** `index.html`, `style.css`, `script.js`. Хостится бесплатно на **GitHub Pages** с привязкой к поддомену `kegel.t40.ru` (через CNAME-запись на `dmp40.github.io`).
2. **Backend (Микросервис):** `backend/main.py` (Python + FastAPI + PostgreSQL). Крутится на VPS в директории `/opt/kegel-api` на локальном порту **`8015`**.
3. **Проксирование (Nginx):** Запросы с фронтенда идут по HTTPS на `https://t40.ru...`, откуда Nginx перенаправляет их на `http://127.0.0...`.

---

## 💻 Локальная разработка и тестирование (VS Code)

Для локальной работы нужно запустить два процесса в разных терминалах VS Code:

### 1. Запуск Python-бэкенда (порт `8015`)
Убедись, что локальный PostgreSQL запущен, создана база `kegel_db` и заполнен файл `backend/.env`:
```env
DB_NAME=kegel_db
DB_USER=postgres
DB_PASSWORD=твой_локальный_пароль
DB_HOST=127.0.0.1
DB_PORT=5432
```
Запуск сервера с автоперезагрузкой при изменении кода:
```bash
uvicorn backend.main:app --reload --port 8015
```

### 2. Запуск фронтенда (порт `5500`)
Во втором терминале VS Code:
```bash
python -m http.server 5500
```
Открыть в браузере: `http://127.0.0.1:5500`

> **Важно перед деплоем:** В `script.js` для локального теста используется `http://localhost:8015/api/kegel`, а для продакшена должно быть прописано `https://t40.ru`.

---

## 🚀 Деплой и обновление

### Обновление фронтенда (GitHub Pages)
1. Сохранить изменения в `index.html`, `style.css`, `script.js`.
2. Убедиться, что папка `backend/` и файл `.env` находятся в `.gitignore`.
3. В VS Code сделать **Commit** и **Sync Changes** (вкладка Source Control).
4. Сайт обновится через 1–2 минуты. Чтобы сбросить кэш браузера, нажать `Ctrl + F5` (или поменять версию в `index.html`: `script.js?v=2`).

### Обновление бэкенда на VPS (`/opt/kegel-api`)
После редактирования `/opt/kegel-api/main.py` обязательно перезапустить службу `systemd`:
```bash
sudo systemctl restart kegel-api
```

---

## 🛠 Шпаргалка по администрированию VPS

### Управление службой FastAPI (`systemd`)
* **Проверить статус (работает ли сервис):**
  ```bash
  sudo systemctl status kegel-api
  ```
* **Перезапустить после правок в `main.py` или `.env`:**
  ```bash
  sudo systemctl restart kegel-api
  ```
* **Остановить / Запустить:**
  ```bash
  sudo systemctl stop kegel-api
  sudo systemctl start kegel-api
  ```

### Работа с базой данных PostgreSQL на сервере
* **Подключиться к базе:**
  ```bash
  sudo -u postgres psql -d kegel_db
  ```
* **Посмотреть текущее число сжатий и время обновления:**
  ```sql
  SELECT * FROM kegel_stats;
  ```
* **Сбросить или скорректировать счетчик вручную:**
  ```sql
  UPDATE kegel_stats SET total_squeezes = 0 WHERE id = 1;
  ```
* **Выйти из консоли PostgreSQL:** `\q`

---

## 🔍 Поиск ошибок и просмотр логов

### 1. Проверка работоспособности API одной командой
* **Проверка напрямую на сервере (минуя Nginx и SSL):**
  ```bash
  curl http://127.0.0
  ```
* **Проверка снаружи (через Nginx и HTTPS):**
  ```bash
  curl https://t40.ru
  ```
  *Ожидаемый ответ:* `{"total_squeezes": 12}`

### 2. Логи Python-бэкенда (ошибки БД, ошибки 500)
* **Смотреть логи в реальном времени (выход — `Ctrl + C`):**
  ```bash
  sudo journalctl -u kegel-api -f
  ```
* **Посмотреть последние 50 строк логов:**
  ```bash
  sudo journalctl -u kegel-api -n 50 --no-pager
  ```

### 3. Логи и проверка Nginx (ошибки 404, 502 Bad Gateway)
* **Проверить синтаксис конфигов перед перезагрузкой:**
  ```bash
  sudo nginx -t
  ```
* **Перезагрузить Nginx без обрыва соединений:**
  ```bash
  sudo systemctl reload nginx
  ```
* **Посмотреть ошибки Nginx:**
  ```bash
  sudo tail -n 50 /var/log/nginx/error.log
  ```

### 4. Частые проблемы в браузере (DevTools — `F12` → вкладка `Network`)
* **Счетчик показывает `—`, в Network запрос красный со статусом `200 OK`:** Ошибка **CORS**. Проверь список `allow_origins` в `/opt/kegel-api/main.py` — там должен быть `https://t40.ru` (без слэша на конце) и перезапущена служба `kegel-api`.
* **Ошибка `net::ERR_NAME_NOT_RESOLVED`:** Опечатка в домене `API_BASE` внутри `script.js`.
* **Статус `502 Bad Gateway`:** Остановлен сервис `kegel-api` на порту `8015`. Запусти `sudo systemctl start kegel-api`.
* **Статус `500 Internal Server Error`:** Проблема с подключением к PostgreSQL (проверь `/opt/kegel-api/.env` и лог `journalctl -u kegel-api`).
