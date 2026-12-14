#!/bin/zsh
set -eu
cd -- "${0:A:h}/dist" || exit 1
exec /usr/bin/python3 - "$@" <<'PY'
from http.client import HTTPConnection
from pathlib import Path
import http.client
import socket
import subprocess
import sys
import time

host = '127.0.0.1'
root = Path.cwd()
index = (root / 'index.html').read_bytes()


def ready(port):
    connection = HTTPConnection(host, port, timeout=1)
    try:
        connection.request('GET', '/index.html')
        response = connection.getresponse()
        return response.status == 200 and response.read(len(index) + 1) == index
    except (OSError, http.client.HTTPException):
        return False
    finally:
        connection.close()


def open_game(port):
    url = f'http://{host}:{port}/?version=meadows'
    print(f'天鹅湖 V2  {url}', flush=True)
    if '--no-open' not in sys.argv:
        subprocess.run(['/usr/bin/open', url], check=True)
    sys.exit(0)


port = 8798
if ready(port):
    open_game(port)
with socket.socket() as probe:
    probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        probe.bind((host, port))
    except OSError:
        probe.bind((host, 0))
        port = probe.getsockname()[1]
        print('8798 端口正在使用，临时使用空闲端口。')

command = ['/usr/bin/python3', '-m', 'http.server', str(port),
           '--bind', host, '--directory', str(root)]
process = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL, start_new_session=True)
for _ in range(40):
    time.sleep(.1)
    if ready(port):
        open_game(port)
    if process.poll() is not None:
        break
if process.poll() is None:
    process.terminate()
sys.exit('预览启动失败，请检查“文稿”文件夹的访问权限。')
PY
