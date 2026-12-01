#!/usr/bin/env bash
# Install-test the Hydra .deb on a disposable Ubuntu machine, the Linux workflow's runner. The package must install
# beside Ubuntu's own `hydra` package (THC-Hydra) in either order and leave /usr/bin/hydra to it. Given an earlier
# Hydra .deb named `hydra`, the script records what installing straight over it would do (apt may upgrade `hydra` to
# THC-Hydra to settle the conflict) and checks the upgrade guide's path: remove it, then install, leaving no trace of
# it. The script installs and removes system packages with sudo: never run it on a computer someone uses.
# Usage: check-linux-deb-install.sh <directory holding the new .deb> [<earlier Hydra .deb named hydra>]
set -uo pipefail

# apt reads an argument as a file only when it starts with `./` or `/`, so the path is made absolute.
new_deb=$(ls "$(cd "$1" && pwd -P)"/*.deb)
old_deb=${2:-}
work=${RUNNER_TEMP:-$(mktemp -d)}
failures=0

fail() { echo "FAIL: $*"; failures=$((failures + 1)); }
ok() { echo "ok: $*"; }
note() { echo "note: $*"; }
apt_get() { sudo DEBIAN_FRONTEND=noninteractive apt-get -y -q "$@"; }
installed() { [[ $(dpkg-query -W -f='${Status}' "$1" 2>/dev/null) == 'install ok installed' ]]; }
version_of() { dpkg-query -W -f='${Version}' "$1" 2>/dev/null; }
# THC-Hydra's help banner names van Hauser/THC. The output is captured whole rather than piped, so under `pipefail`
# neither the help command's own exit status nor a pipe closed early can turn a match into a mismatch.
thc_on_path() { local out; out=$(timeout 30 /usr/bin/hydra -h 2>&1); [[ $out == *'van Hauser'* ]]; }
expect_thc() {
  if installed hydra && [[ $(version_of hydra) != 0.* ]] && thc_on_path; then ok "THC-Hydra $(version_of hydra) installed and /usr/bin/hydra runs it ($1)"
  else fail "THC-Hydra is not installed or /usr/bin/hydra does not run it ($1): hydra $(version_of hydra), /usr/bin/hydra -> $(readlink -f /usr/bin/hydra)"; fi
}
expect_new() {
  if installed hydra-desktop && [[ $(readlink -f /usr/bin/hydra-desktop) == /opt/Hydra/hydra-desktop ]]; then ok "hydra-desktop installed and /usr/bin/hydra-desktop runs /opt/Hydra/hydra-desktop ($1)"
  else fail "hydra-desktop is not installed or /usr/bin/hydra-desktop is wrong ($1): $(readlink -f /usr/bin/hydra-desktop)"; fi
}
reset() {
  sudo apt-mark unhold hydra >/dev/null 2>&1
  installed hydra-desktop && apt_get purge hydra-desktop >/dev/null
  installed hydra && apt_get purge hydra >/dev/null
  apt_get autoremove >/dev/null
  if installed hydra || installed hydra-desktop; then fail 'could not reset to a machine without either package'; fi
}

echo '::group::Package fields and contents'
[[ $(dpkg-deb -f "$new_deb" Package) == hydra-desktop ]] && ok 'Package: hydra-desktop' || fail "Package: $(dpkg-deb -f "$new_deb" Package)"
[[ $(dpkg-deb -f "$new_deb" Conflicts) == 'hydra (<< 1~)' ]] && ok 'Conflicts: hydra (<< 1~)' || fail "Conflicts: $(dpkg-deb -f "$new_deb" Conflicts)"
[[ $(dpkg-deb -f "$new_deb" Replaces) == 'hydra (<< 1~)' ]] && ok 'Replaces: hydra (<< 1~)' || fail "Replaces: $(dpkg-deb -f "$new_deb" Replaces)"
[[ -z $(dpkg-deb -f "$new_deb" Provides) ]] && ok 'no Provides' || fail "Provides: $(dpkg-deb -f "$new_deb" Provides)"
paths=$(dpkg-deb -c "$new_deb" | awk '{ print $6 }')
grep -qx './opt/Hydra/hydra-desktop' <<<"$paths" && ok 'ships /opt/Hydra/hydra-desktop' || fail 'no /opt/Hydra/hydra-desktop'
grep -qx -e './opt/Hydra/hydra' -e './usr/bin/hydra' <<<"$paths" && fail 'ships /opt/Hydra/hydra or /usr/bin/hydra' || ok 'ships neither /opt/Hydra/hydra nor /usr/bin/hydra'
entry=$(dpkg-deb --fsys-tarfile "$new_deb" | tar -xO ./usr/share/applications/hydra.desktop)
grep -q '^Exec=/opt/Hydra/hydra-desktop\( \|$\)' <<<"$entry" && ok 'hydra.desktop runs /opt/Hydra/hydra-desktop' || fail "hydra.desktop: $(grep '^Exec=' <<<"$entry")"
icon=$(grep '^Icon=' <<<"$entry" | cut -d= -f2)
grep -q "^./usr/share/icons/hicolor/512x512/apps/${icon}.png$" <<<"$paths" && ok "hydra.desktop names icon ${icon}, which the package installs" || fail "icon ${icon} is not installed"
echo '::endgroup::'

echo '::group::Prepare'
apt_get update >/dev/null && ok 'package lists updated' || fail 'apt-get update failed'
note "Ubuntu's hydra candidate: $(apt-cache policy hydra | awk '/Candidate:/ { print $2 }')"
echo '::endgroup::'

echo '::group::THC-Hydra first, then hydra-desktop'
reset
apt_get install hydra >/dev/null && apt_get install "$new_deb" >/dev/null || fail 'install failed'
expect_thc 'THC-Hydra first'
expect_new 'THC-Hydra first'
apt-get -s upgrade | grep -E '^(Inst|Remv) hydra(-desktop)? ' && fail 'apt upgrade would change hydra or hydra-desktop' || ok 'apt upgrade leaves both alone'
apt_get remove hydra-desktop >/dev/null || fail 'remove failed'
[[ ! -e /usr/bin/hydra-desktop ]] && ok 'removing hydra-desktop removes /usr/bin/hydra-desktop' || fail '/usr/bin/hydra-desktop is left behind'
expect_thc 'after removing hydra-desktop'
echo '::endgroup::'

echo '::group::hydra-desktop first, then THC-Hydra'
reset
apt_get install "$new_deb" >/dev/null && apt_get install hydra >/dev/null || fail 'install failed'
expect_new 'hydra-desktop first'
expect_thc 'hydra-desktop first'
echo '::endgroup::'

if [[ -n $old_deb ]]; then
  echo '::group::Earlier Hydra package named hydra, removed, then hydra-desktop'
  reset
  apt_get install "$old_deb" >/dev/null || fail 'installing the earlier Hydra package failed'
  note "earlier package: hydra $(version_of hydra); /usr/bin/hydra -> $(readlink -f /usr/bin/hydra)"
  note "what apt upgrade would do with it: $(apt-get -s upgrade | grep -E '^Inst hydra ' || echo 'nothing')"
  note "what installing hydra-desktop straight over it would do: $(apt-get -s install "$new_deb" | grep -E '^(Inst|Remv) hydra ' | tr '\n' ' ' || echo 'nothing')"
  sudo apt-mark hold hydra >/dev/null
  if apt_get install "$new_deb" >/dev/null 2>"$work/held.log"; then fail 'installed although hydra is held'
  elif grep -qi 'held' "$work/held.log"; then ok "a held hydra stops the install: $(tail -n 1 "$work/held.log")"
  else fail "the install failed for another reason: $(tail -n 1 "$work/held.log")"; fi
  sudo apt-mark unhold hydra >/dev/null
  apt_get remove hydra >/dev/null || fail 'removing the earlier hydra package failed'
  apt_get install "$new_deb" >/dev/null || fail 'install after removing the earlier package failed'
  installed hydra && fail "a package named hydra is installed: $(version_of hydra)" || ok 'no package named hydra is installed'
  expect_new 'after removing the earlier package'
  [[ ! -e /usr/bin/hydra && ! -L /usr/bin/hydra ]] && ok 'no /usr/bin/hydra is left' || fail "/usr/bin/hydra is left: -> $(readlink -f /usr/bin/hydra)"
  [[ ! -e /opt/Hydra/hydra ]] && ok 'no /opt/Hydra/hydra is left' || fail '/opt/Hydra/hydra is left'
  update-alternatives --query hydra >/dev/null 2>&1 && fail 'an alternative named hydra is left' || ok 'no alternative named hydra is left'
  echo '::endgroup::'

  echo '::group::Earlier Hydra package, then THC-Hydra over it, then hydra-desktop'
  reset
  apt_get install "$old_deb" >/dev/null && apt_get install hydra >/dev/null || fail 'install failed'
  note "after THC-Hydra replaced the earlier package: hydra $(version_of hydra); /usr/bin/hydra -> $(readlink -f /usr/bin/hydra); /opt/Hydra $([[ -e /opt/Hydra ]] && echo present || echo absent); alternative hydra: $(update-alternatives --query hydra 2>&1 | head -n 1)"
  apt_get install "$new_deb" >/dev/null || fail 'install failed'
  expect_new 'after the swap'
  expect_thc 'after the swap'
  echo '::endgroup::'
else
  note 'no earlier Hydra .deb given: the takeover cases did not run'
fi

reset
if (( failures > 0 )); then echo "$failures check(s) failed"; exit 1; fi
echo 'all checks passed'
