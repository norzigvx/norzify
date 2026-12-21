<div align="center">
  <img src="build/icon.png" alt="Norzify Logo" width="120" height="120" />
  <h1>Norzify</h1>
  <p>
    <strong>Удобный и бесплатный десктопный музыкальный плеер нового поколения</strong><br/>
    Гибридный стриминг (SoundCloud, YouTube Music, локальная библиотека), космическая «Моя волна», комнаты «Слушать вместе» и облачные профили.
  </p>

  <p>
    <a href="https://github.com/norzigvx/norzify/releases">
      <img src="https://img.shields.io/badge/version-v1.5.19-blueviolet?style=for-the-badge" alt="Version" />
    </a>
    <img src="https://img.shields.io/badge/platform-Windows-0078D6?style=for-the-badge&logo=windows&logoColor=white" alt="Platform" />
    <img src="https://img.shields.io/badge/Electron-React%20%2B%20TS-47848F?style=for-the-badge&logo=electron&logoColor=white" alt="Electron" />
    <a href="https://github.com/norzigvx/norzify/releases">
      <img src="https://img.shields.io/github/downloads/norzigvx/norzify/total?style=for-the-badge&color=success&label=Downloads" alt="Downloads" />
    </a>
  </p>

  <p>
    <a href="#-основные-возможности">Возможности</a> •
    <a href="#-установка">Скачать</a> •
    <a href="#-стек-технологий">Стек</a> •
    <a href="#-разработка-и-сборка">Сборка</a>
  </p>
</div>

---

## ✨ Основные возможности

### 🌌 Потоки, поиск и чарты
- **Космическая «Моя волна»**: персональный поток с кинетической сферой, реагирующей на бит, настройкой настроения (*Для тебя / Энергичный / Спокойный*) и языка треков (*RU / EN / Авто*).
- **Волна по треку**: точная подборка в жанре и вайбе выбранного трека.
- **Умный поиск**: SoundCloud, YouTube Music и локальные файлы с поиском треков, артистов, альбомов и плейлистов, историей запросов и сортировкой.
- **Чарты**: единые для всех пользователей 4-колоночные чарты (Треки, Плейлисты, Исполнители, Альбомы) по России и Западу.
- **Импорт плейлистов**: перенос плейлистов из **Spotify**, **Яндекс Музыки** и **SoundCloud**.

### 👥 Социальные функции и облако
- **Облачные профили**: синхронизация плейлистов, лайков, дизлайков, истории, статистики и кастомизации между устройствами.
- **Кастомизация профиля**: загрузка аватара, баннера и фона (включая GIF), **31 рамка аватара**, **28 рамок карточки**, **12 градиентов ника** + конструктор собственного статичного/анимированного градиента, **Полка вкуса** (до 3 треков, альбомов и исполнителей).
- **Друзья и совместимость**: поиск по `@username` или `NRZ-ID`, статус прослушивания в реальном времени, процент музыкальной совместимости и время, проведённое вместе в комнатах.
- **Комнаты «Слушать вместе»**: синхронное воспроизведение и общие Audio FX с хостом, приватные комнаты по коду и публичные комнаты.
- **Шаринг плейлистов**: отправка плейлистов друзьям с автосинхронизацией обновлений.

### 🎧 Плеер, звук и визуал
- **25 тем оформления**: от чистого OLED и динамического Glow под обложку до светлых тем, GTA VI, Spotify, SoundCloud и Yandex Music.
- **3D Tilt-интерфейс**: плавный 3D-наклон карточек и кнопок с `1px` световой гранью за курсором (отключается в настройках).
- **Audio FX и эквалайзер**: 10-полосный эквалайзер с пресетами, Bass Boost, 8D Audio, Slowed, Nightcore, регулировка скорости и питча, Crossfade (0–12 с), выбор аудиовыхода.
- **Синхронная лирика**: караоке-лирика (LRCLIB + fallback на Genius) с несколькими стилями анимации.
- **Fullscreen плеер, Мини-виджет поверх всех окон и Ambient-скринсейвер** при бездействии.
- **Discord Rich Presence** и системные медиа-клавиши (SMTC).
- **Offline Vault**: скачивание треков и альбомов в локальное хранилище.

---

## 📦 Установка

1. Перейди во вкладку **[Releases](https://github.com/RoksanIk/norzify/releases)**.
2. Скачай **`Norzify-Setup.exe`** из последнего релиза.
3. Запусти файл (portable-версия, установка не требуется).

> Если Windows SmartScreen покажет предупреждение, нажми **«Подробнее» → «Выполнить в любом случае»**.

---

## 🛠 Стек технологий

<p>
  <img src="https://img.shields.io/badge/Electron-191970?style=flat-square&logo=Electron&logoColor=white" />
  <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
  <img src="https://img.shields.io/badge/TypeScript-007ACC?style=flat-square&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white" />
  <img src="https://img.shields.io/badge/Framer_Motion-0055FF?style=flat-square&logo=framer&logoColor=white" />
  <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" />
</p>

---

## 💻 Разработка и сборка

1. Установите **Node.js 20+**.
2. Положите `yt-dlp.exe` и `ffmpeg.exe` в папку `bin/` (или добавьте их в системный `PATH`).
3. Установите зависимости и запустите в dev-режиме:
```bash
npm install
npm run typecheck
npm run start
```
4. Сборка portable `.exe` для Windows:
```bash
npm run build
npx electron-builder --win portable
```
