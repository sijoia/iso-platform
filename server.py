import http.server
import socketserver
import os
import socket

PORT = 8899
HOST = "0.0.0.0"
DIR = os.path.dirname(os.path.abspath(__file__))
os.chdir(DIR)

Handler = http.server.SimpleHTTPRequestHandler

class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True

try:
    with ReusableTCPServer((HOST, PORT), Handler) as httpd:
        print(f"ISO9001 质量体系平台已启动 ✓")
        print(f"  本机访问: http://127.0.0.1:{PORT}")
        try:
            lan_ip = socket.gethostbyname(socket.gethostname())
            print(f"  局域网访问: http://{lan_ip}:{PORT}")
        except:
            pass
        print(f"  按 Ctrl+C 停止服务")
        httpd.serve_forever()
except OSError as e:
    print(f"启动失败: {e}")
    print(f"端口 {PORT} 被占用，请先执行: lsof -ti :{PORT} | xargs kill -9")
