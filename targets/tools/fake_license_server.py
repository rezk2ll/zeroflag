import socket

srv = socket.socket()
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(('127.0.0.1', 15128))          # the port: mov cx, 3B18      
srv.listen(5)
print('listening on 127.0.0.1:15128')
while True:
    c, _ = srv.accept()
    print('client says:', c.recv(256))
    c.sendall(b'OK\n')                   # the two bytes the client compares: 4F 4B
    c.close()
