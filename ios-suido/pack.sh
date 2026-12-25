#!/bin/sh
# 水道概算の iPhone アプリの材料を、指定したフォルダに並べる（GitHub Actions の build-suido-ipa.yml が使う）。リポジトリの一番上で動かす。
# 例：sh ios-suido/pack.sh /tmp/suido ／ 出す前に ios-suido/project.yml の CURRENT_PROJECT_VERSION を1つ上げること
set -e
T="$1"; W="$T/Resources/web"
mkdir -p "$W"
cp -r ios-suido/project.yml ios-suido/Sources "$T/"
cp -r ios-suido/Resources/Assets.xcassets "$T/Resources/"
cp -r reader.html css js vendor old suido "$W/"
echo '<!doctype html><meta charset="utf-8"><title>前のアプリの保存を読む</title>' > "$W/old-storage.html"
