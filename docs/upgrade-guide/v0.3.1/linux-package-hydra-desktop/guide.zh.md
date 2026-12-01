---
kind: upgrade-guide
description: "Linux `.deb` 现在是软件包 `hydra-desktop`，命令为 `hydra-desktop`；此前是 `hydra`，即 Ubuntu 与 Debian 为 THC-Hydra 使用的软件包名和命令名。"
---
# Linux `.deb` 的软件包与命令现在是 `hydra-desktop`

[English](guide.md) | 中文

## 变更

Hydra 0.3.x 以软件包 `hydra` 发布其 `.deb`，并把应用的命令放在 `/usr/bin/hydra`。Ubuntu 与 Debian 已有名为 `hydra` 的软件包：网络登录破解工具 THC-Hydra，版本为 9 及以上。由于 apt 只看到一个软件包名，安装 Hydra 的 `.deb` 会替换 THC-Hydra，而 `apt upgrade` 可能用 THC-Hydra 替换 Hydra。

现在软件包是 `hydra-desktop`，命令是 `/usr/bin/hydra-desktop`。应用仍安装到 `/opt/Hydra`，菜单项仍是 `hydra.desktop`，设置与会话仍在原处（`~/.dsh` 与 `~/.config/Hydra`）。该软件包只与名为 `hydra` 的早期 Hydra 软件包（版本低于 1）冲突，并可与 THC-Hydra 并存安装。已安装 Hydra 0.3.x 时，apt 可能通过把 `hydra` 升级为 THC-Hydra 来解决该冲突，而不是移除它，因此请先移除 Hydra 0.3.x。

所有安装过 `.deb` 的用户都受影响。AppImage 不受影响：它不安装软件包，文件名仍沿用 `hydra-<version>-linux-x86_64-unsigned.AppImage` 格式。

## 迁移

1. 查明 `hydra` 是什么：`dpkg-query -W hydra`。以 `0.3` 开头的版本是 Hydra 0.3.x；版本 9 及以上是 THC-Hydra，此时跳过第 2 步。如果曾用 `sudo apt-mark hold hydra` 锁定该软件包，先用 `sudo apt-mark unhold hydra` 解除锁定。
2. 移除 Hydra 0.3.x：`sudo apt remove hydra`。设置与会话保留在 `~/.dsh` 与 `~/.config/Hydra`。跳过这一步会让 apt 在第 3 步把 `hydra` 升级为 THC-Hydra；如不需要它，`sudo apt remove hydra` 可再次移除 THC-Hydra。
3. 在下载目录中安装新的 `.deb`：`sudo apt install ./hydra-<version>-linux-amd64-unsigned.deb`。
4. 在启动应用的脚本与启动器中把 `hydra` 改为 `hydra-desktop`，并用 `sudo apt remove hydra-desktop` 卸载应用。
5. 如需安装 THC-Hydra，运行 `sudo apt install hydra`；它不再移除 Hydra。
6. 确认迁移结果：`dpkg -s hydra-desktop` 报告 `Status: install ok installed`，`readlink -f /usr/bin/hydra-desktop` 输出 `/opt/Hydra/hydra-desktop`，且 `dpkg-query -W hydra` 不显示 `0.3` 版本。
