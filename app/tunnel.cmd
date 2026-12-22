@echo off
setlocal
echo Keep this window open. Ctrl+C closes the SSH tunnel.
ssh -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -L 127.0.0.1:13306:127.0.0.1:3306 root@192.168.10.10
pause
