---
kind: upgrade-guide
description: "The Linux `.deb` is now the package `hydra-desktop` with the command `hydra-desktop`; it was `hydra`, the package and command name Ubuntu and Debian give THC-Hydra."
---
# The Linux `.deb` package and command are now `hydra-desktop`

English | [中文](guide.zh.md)

## Change

Hydra 0.3.x shipped its `.deb` as the package `hydra`, which put the app's command at `/usr/bin/hydra`. Ubuntu and Debian already ship a package named `hydra`: THC-Hydra, a network login cracker, version 9 and later. Because apt sees one package name, installing Hydra's `.deb` replaced THC-Hydra, and `apt upgrade` can replace Hydra with THC-Hydra.

Now the package is `hydra-desktop` and the command is `/usr/bin/hydra-desktop`. The app still installs to `/opt/Hydra`, its menu entry is still `hydra.desktop`, and settings and sessions stay where they were (`~/.dsh` and `~/.config/Hydra`). The package conflicts only with an earlier Hydra package named `hydra` (versions below 1) and installs beside THC-Hydra. While Hydra 0.3.x is installed, apt can settle that conflict by upgrading `hydra` to THC-Hydra instead of removing it, so remove Hydra 0.3.x first.

Everyone who installed the `.deb` is affected. The AppImage is not: it installs no package, and its file name keeps the `hydra-<version>-linux-x86_64-unsigned.AppImage` pattern.

## Migration

1. Find out what `hydra` is: `dpkg-query -W hydra`. A version starting with `0.3` is Hydra 0.3.x; a version 9 or later is THC-Hydra, and then you skip step 2. If you held the package with `sudo apt-mark hold hydra`, release it first with `sudo apt-mark unhold hydra`.
2. Remove Hydra 0.3.x: `sudo apt remove hydra`. Settings and sessions stay in `~/.dsh` and `~/.config/Hydra`. Skipping this step lets apt upgrade `hydra` to THC-Hydra during step 3; `sudo apt remove hydra` removes THC-Hydra again if you do not want it.
3. Install the new `.deb` from its download folder: `sudo apt install ./hydra-<version>-linux-amd64-unsigned.deb`.
4. Replace `hydra` with `hydra-desktop` in scripts and launchers that start the app, and uninstall it with `sudo apt remove hydra-desktop`.
5. To install THC-Hydra, run `sudo apt install hydra`; it no longer removes Hydra.
6. Confirm the migration: `dpkg -s hydra-desktop` reports `Status: install ok installed`, `readlink -f /usr/bin/hydra-desktop` prints `/opt/Hydra/hydra-desktop`, and `dpkg-query -W hydra` shows no `0.3` version.
