#!/bin/sh
# Builds the app and creates dist/budget-<version>.zip, a ready-to-run package
# that needs only Node.js (no npm install).
set -e
cd "$(dirname "$0")/.."
VERSION="${1:-$(node -p "require('./package.json').version")}"
NAME="budget-$VERSION"

npm run build
rm -rf "dist/$NAME" "dist/$NAME.zip"
mkdir -p "dist/$NAME"
cp -r build "dist/$NAME/build"
cp release/* "dist/$NAME/"
node -e "const p=require('./package.json');require('fs').writeFileSync('dist/$NAME/package.json',JSON.stringify({name:p.name,version:p.version,type:'module',private:true},null,2))"
(cd dist && zip -qr "$NAME.zip" "$NAME")
echo "Created dist/$NAME.zip"
