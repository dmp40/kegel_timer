# KegelTimer — Онлайн-тренажер упражнений Кегеля

Браузерный таймер для тренировки мышц тазового дна с визуальными, звуковыми и вибро-сигналами, сохранением личного прогресса в браузере и общим счетчиком выполненных сжатий сообщества в реальном времени.

* **Боевой сайт (Frontend):** `https://t40.ru` (хостинг: GitHub Pages)
* **API счетчика (Backend):** `https://t40.ru` (хостинг: собственный VPS)
* **Репозиторий бэкапов (Private):** `https://github.com`

---

## 🏗 Архитектура проекта

Проект разделен на две независимые части:
1. **Frontend (Статика):** `index.html`, `style.css`, `script.js`, `sw.js`, `manifest.json`, `favicon.svg`. Хостится бесплатно на **GitHub Pages** с привязкой к поддомену `kegel.t40.ru` (через CNAME-запись на `dmp40.github.io`).
2. **Backend (Микросервис):** `backend/main.py` (Python + FastAPI + PostgreSQL). Крутится на VPS в директории `/opt/kegel-api` на локальном порту **`8015`**.
3. **База данных (PostgreSQL):** База `kegel_db` с двумя таблицами:
   * `kegel_stats` — общий счетчик за всё время (`total_squeezes`).
   * `kegel_daily_stats` — агрегация сжатий по датам (`stat_date`) для вывода статистики за сегодня, за последние 7 дней и по месяцам.
4. **Проксирование (Nginx):** Запросы с фронтенда идут по HTTPS на `https://t40.ru...`, откуда Nginx перенавляет их на `http://127.0.0...`.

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
NTFY_URL=https://ntfy.sh/kegel-**********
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
2. Обновить версию параметров `?v=...` в `index.html` и имя кэша в `sw.js`, чтобы браузеры пользователей сразу подтянули свежий код.
3. Убедиться, что папка `backend/` и файл `.env` находятся в `.gitignore`.
4. В VS Code сделать **Commit** и **Sync Changes** (вкладка Source Control).

### Обновление бэкенда на VPS (`/opt/kegel-api`)
После редактирования `/opt/kegel-api/main.py` обязательно перезапустить службу `systemd`:
```bash
sudo systemctl restart kegel-api
```

---

## 💾 Автоматические бэкапы и уведомления (ntfy)

На сервере настроено ежедневное резервное копирование базы `kegel_db`, кода `main.py` и самого скрипта `backup.sh` в приватный репозиторий GitHub Releases с ротацией (хранятся последние **10 релизов**).

### Как устроен процесс (`/opt/kegel-api/backup.sh`)
* **Расписание (`crontab`):** Скрипт запускается автоматически каждый день в **10:00 утра** по времени сервера от имени пользователя `dmp`.
* **Секреты (`/opt/kegel-api/.env`):** Пароль от базы `DB_PASSWORD` и URL топика `NTFY_URL` подгружаются из `.env` и **не попадают** в архив бэкапа.
* **Уведомления (`ntfy`):** После загрузки архива в релиз скрипт запрашивает из базы статистику за вчерашний день и общее число сжатий, отправляя push-уведомление на телефон через `ntfy`.

### Полезные команды для управления бэкапами
* **Запустить бэкап вручную прямо сейчас:**
  ```bash
  /opt/kegel-api/backup.sh
  ```
* **Посмотреть лог последнего автоматического запуска:**
  ```bash
  cat ~/kegel_backup.log
  ```
* **Изменить время запуска по расписанию:**
  ```bash
  crontab -e
  ```
  *(Текущая строка: `0 10 * * * /opt/kegel-api/backup.sh > /home/dmp/kegel_backup.log 2>&1`)*

### Как восстановить базу данных из релиза на новом сервере
1. Скачай нужный архив `kegel_backup_YYYY-MM-DD_HH-MM.tar.gz` из раздела **Releases** репозитория `dmp40/kegel-backups`.
2. Распакуй архив:
   ```bash
   tar -xzf kegel_backup_2026-12-16_10-00.tar.gz
   ```
3. Создай чистую базу `kegel_db` и пользователя `kegel_user`, затем восстанови дамп:
   ```bash
   sudo -u postgres psql -d kegel_db < kegel_db_2026-12-16_10-00.sql
   ```
4. Скопируй `main.py` и `backup.sh` в `/opt/kegel-api/`, создай `.env` с паролями и запусти службу `kegel-api`.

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

### Работа с базой данных PostgreSQL на сервере
* **Подключиться к базе:**
  ```bash
  sudo -u postgres psql -d kegel_db
  ```
* **Посмотреть общий счетчик и историю по дням:**
  ```sql
  SELECT * FROM kegel_stats;
  SELECT * FROM kegel_daily_stats ORDER BY stat_date DESC LIMIT 10;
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
* **Сайт не обновляется после пуша на GitHub:** Кэш Service Worker (`sw.js`). В DevTools перейди во вкладку **Application → Service Workers → Unregister** и нажми `Ctrl + F5`.
* **Статус `502 Bad Gateway`:** Остановлен сервис `kegel-api` на порту `8015`. Запусти `sudo systemctl start kegel-api`.
* **Статус `500 Internal Server Error`:** Проблема с подключением к PostgreSQL (проверь `/opt/kegel-api/.env` и лог `journalctl -u kegel-api`).
