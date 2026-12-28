#!/bin/sh
# Rebuilds Ontos-Setup.exe on Linux (needs mono-mcs, nsis, node, and PresentMon in vendor/).
set -e
cd "$(dirname "$0")"
rm -rf dist
A=dist/payload/resources/app B=dist/payload/resources/bin
mkdir -p $A $B
cp -r app/main.js app/preload.js app/services app/ui app/icon.png app/icon.ico app/package.json app/package-lock.json $A/
(cd $A && npm ci --omit=dev --ignore-scripts --silent && rm package-lock.json)
# the release build passes the version (from the tag) and the repository the app should look for updates in
V=${VERSION:-$(node -p "require('./app/package.json').version")}
node -e 'const fs = require("fs"), [f, v, r] = process.argv.slice(1), p = JSON.parse(fs.readFileSync(f)); p.version = v; p.ontosRepo = r; fs.writeFileSync(f, JSON.stringify(p, null, 2))' $A/package.json "$V" "${ONTOS_REPO:-}"
# Must use the real .NET Framework reference libraries: mono's own put some types (Queue<T>) in other DLLs,
# and the helper then dies on Windows with TypeLoadException.
R=/usr/lib/mono/4.8-api
mcs -nologo -nostdlib -noconfig -target:winexe -platform:x64 -optimize -r:$R/mscorlib.dll -r:$R/System.dll -r:$R/System.Web.Extensions.dll -r:$R/System.Drawing.dll -r:$R/System.Management.dll -out:$B/OntosHelper.exe native/Helper.cs native/Frost.cs
monodis --typeref $B/OntosHelper.exe | grep -qF '[System]System.Collections.Generic.Queue`1' || { echo "helper built against the wrong libraries" >&2; exit 1; }
cp native/media.ps1 native/band.ps1 vendor/PresentMon.exe vendor/PresentMon-LICENSE.txt $B/
makensis -V2 "-DVERSION=$V" installer.nsi
