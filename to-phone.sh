#!/usr/bin/env bash
# Turn a WAV from Drone Mixer into a small file for a phone.
# Usage: to-phone.sh input.wav [m4a|mp3] [kbps]
# m4a uses afconvert on a Mac and ffmpeg anywhere else. mp3 always needs ffmpeg.
set -eu
in="${1:?Give the WAV file to convert}"
kind="${2:-m4a}"
kbps="${3:-96}"
out="${in%.*}.$kind"
[ -e "$out" ] && { echo "$out already exists. Move it or rename it first." >&2; exit 1; }
need_ffmpeg() { command -v ffmpeg >/dev/null || { echo "ffmpeg is not installed. Install it first." >&2; exit 1; }; }
case "$kind" in
  m4a)
    if command -v afconvert >/dev/null; then
      afconvert -f m4af -d aac -b $((kbps * 1000)) "$in" "$out"
    else
      need_ffmpeg; ffmpeg -loglevel error -i "$in" -codec:a aac -b:a "${kbps}k" "$out"
    fi ;;
  mp3) need_ffmpeg; ffmpeg -loglevel error -i "$in" -codec:a libmp3lame -b:a "${kbps}k" "$out" ;;
  *) echo "Format must be m4a or mp3." >&2; exit 1 ;;
esac
ls -l "$out"
