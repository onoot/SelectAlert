# Notification Preferences Service

Сервис управления предпочтениями уведомлений — единый источник правды для проверки возможности отправки уведомлений пользователям.

## Быстрый старт

### 1. Запустить PostgreSQL

```bash
docker compose up -d
```

### 2. Установить зависимости

```bash
npm install
```

### 3. Применить миграции и seed-данные

```bash
npm run migrate
npm run seed
```

### 4. Запустить сервис

```bash
npm run dev
```

Сервис будет доступен на `http://localhost:3000`.

### 5. Запустить тесты

```bash
npm test                    # unit-тесты
npm run test:int            # интеграционные тесты (требуют БД)
```

## API

### `GET /health`

Проверка состояния сервиса и подключения к БД.

## API

### `GET /users/:id/preferences`

Получение предпочтений пользователя (дефолты + индивидуальные настройки).

### `POST /users/:id/preferences`

Обновление предпочтений пользователя.

```json
{
  "preferences": [
    { "notificationType": "marketing", "channel": "email", "enabled": false }
  ],
  "quietHours": {
    "start": "22:00",
    "end": "08:00",
    "timezone": "Europe/Moscow"
  }
}
```

### `POST /evaluate`

Проверка возможности отправки уведомления.

```json
{
  "userId": "user-1",
  "notificationType": "marketing",
  "channel": "sms",
  "region": "EU",
  "datetime": "2026-05-21T21:30:00Z"
}
```

Ответ:

```json
{
  "decision": "deny",
  "reason": "blocked_by_global_policy"
}
```

## Rate Limiting

- Общий лимит: 100 запросов в минуту на все эндпоинты.
- POST-эндпоинты (`/users`, `/evaluate`): 30 запросов в минуту.

## Graceful Shutdown

При получении `SIGTERM`/`SIGINT` сервис:
1. Перестаёт принимать новые запросы.
2. Закрывает HTTP-сервер.
3. Закрывает пул соединений с PostgreSQL.
4. Если завершение не происходит за 10 секунд — принудительный выход.

## CI/CD

GitHub Actions `.github/workflows/ci.yml`:
- Запускает PostgreSQL в контейнере.
- Проверяет сборку (`npm run build`).
- Запускает миграции и seed.
- Выполняет unit-тесты.
- Выполняет интеграционные тесты.

## Архитектура

Проект разделён на слои:

- **`src/domain/`** — доменные типы (`NotificationType`, `Channel`, `Region` и т.д.)
- **`src/application/`** — бизнес-логика (сервисы предпочтений и проверки)
- **`src/infrastructure/`** — работа с БД, репозитории, логгер
- **`src/api/`** — REST-роуты (Express)

### Бизнес-логика проверки (`POST /evaluate`)

1. **Глобальные политики** — если для пары (тип, канал, регион) есть запрет → `deny`
2. **Настройки пользователя** — если тип/канал выключен → `deny`
3. **Quiet hours** — если текущее время попадает в тихие часы → `deny`
4. Иначе → `allow`
