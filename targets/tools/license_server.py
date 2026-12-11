"""A pretend licence server for lessons 28-29. It listens on 127.0.0.1 only (this PC; nothing
from outside can reach it, and nothing goes out). It answers every request with "NO",
except for the one address that "bought" the program.

    python license_server.py          (stop it with Ctrl+C)
"""
import socket

PAID = {'lena@lena151.example'}
srv = socket.socket(); srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(('127.0.0.1', 15128)); srv.listen(5)
print('licence server listening on 127.0.0.1:15128')
while True:
    c, _ = srv.accept()
    req = c.recv(256).decode(errors='replace').strip()
    parts = req.split()
    answer = 'OK' if len(parts) >= 2 and parts[0] == 'CHECK' and parts[1] in PAID else 'NO'
    print(repr(req), '->', answer)
    c.sendall(answer.encode() + b'\n'); c.close()
