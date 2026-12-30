#!/bin/sh
# Downloads Node.js built for Android (https://github.com/nodejs-mobile/nodejs-mobile).
set -e
cd "$(dirname "$0")"
VERSION=v18.20.4
SHA256=bd7321eaa1a7602fbe0bb87302df2d79d87835cf4363fbdd17c350dbb485c2af
DEST=app/src/main/cpp/libnode
[ -f "$DEST/$VERSION" ] && exit 0

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
curl -fsSL --retry 3 -o "$TMP/node.zip" \
	"https://github.com/nodejs-mobile/nodejs-mobile/releases/download/$VERSION/nodejs-mobile-$VERSION-android.zip"
echo "$SHA256  $TMP/node.zip" | sha256sum -c -
rm -rf "$DEST"
mkdir -p "$DEST"
unzip -q "$TMP/node.zip" -d "$DEST"
touch "$DEST/$VERSION"
