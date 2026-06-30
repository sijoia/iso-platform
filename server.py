import http.server
import socketserver
import os

PORT = 8899
HOST = "0.0.0.0"  # 绑定所有网卡，允许局域网访问
DIR = os.path.dirname(os.path.abspath(__file__))
os.chdir(DIR)

Handler = http.server.SimpleHTTPRequestHandler

with socketserver.TCPServer((HOST, PORT), Handler) as httpd:
    print(f"ISO9001 质量体系平台已启动 ✓")
    print(f"  本机访问: http://127.0.0.1:{PORT}")
    import socket
    try:
        lan_ip = socket.gethostbyname(socket.gethostname())
        print(f"  局域网访问: http://{lan_ip}:{PORT}")
    except:
        pass
    print(f"  按 Ctrl+C 停止服务")
    httpd.serve_forever()
