---
order: 3
title: SignSpeak
featured: true
summary: An Android app that translates sign language from the live camera into text and speech.
stack: [Kotlin, MVVM, StateFlow, CameraX, MediaPipe, Text-to-speech]
date: Feb 2026
role: Team project
threads: [apps, ai]
art: tide
---

People who sign and people who don't need a quick way to understand each other without an interpreter. SignSpeak reads signs from the phone's camera and turns them into text and speech.

## What I built

- **A native Android app in Kotlin**, built with MVVM, a ViewModel and StateFlow to keep the UI, recognition and state apart.
- **On-device recognition.** CameraX feeds MediaPipe gesture recognition that handles two-handed signs and filters by confidence.
- **From signs to speech.** Words are assembled through pause detection and dictionary matching, then read aloud with text-to-speech.

## How it turned out

Recognition runs entirely on the phone, from camera frame to spoken word.
