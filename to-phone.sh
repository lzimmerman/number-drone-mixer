#!/bin/zsh
# Turn a WAV from Drone Mixer into a small file for a phone.
# Usage: to-phone.sh input.wav [m4a|mp3] [kbps]
# m4a uses afconvert, which every Mac has. mp3 needs ffmpeg.
set -eu
in="${1:?Give the WAV file to convert}"
kind="${2:-m4a}"
kbps="${3:-96}"
out="${in:r}.$kind"
[[ -e "$out" ]] && { echo "$out already exists. Move it or rename it first." >&2; exit 1; }
case "$kind" in
  m4a) afconvert -f m4af -d aac -b $((kbps * 1000)) "$in" "$out" ;;
  mp3) ffmpeg -loglevel error -i "$in" -codec:a libmp3lame -b:a "${kbps}k" "$out" ;;
  *) echo "Format must be m4a or mp3." >&2; exit 1 ;;
esac
ls -l "$out"
