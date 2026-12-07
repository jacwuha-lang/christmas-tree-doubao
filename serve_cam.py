#!/usr/bin/env python3
"""
北欧圣诞夜 · 局域网静态文件与手机摄像头 WebRTC 信令服务（零第三方依赖）

用法：
  python3 serve_cam.py             # 默认启用自签名 HTTPS（推荐，手机端允许调用摄像头）
  python3 serve_cam.py --http      # 纯 HTTP 模式
  python3 serve_cam.py --port 8443 # 指定端口
"""
import argparse
import http.server
import json
import os
import socket
import ssl
import subprocess
import tempfile
import threading
import time
import urllib.parse

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOMS = {}
FRAMES = {}
ROOMS_LOCK = threading.Lock()
ROOM_TTL = 1800  # 30 分钟自动清理过期房间


def get_lan_ip():
    # 优先通过 ifconfig 查找真实局域网 IP（避开 198.18.x.x 等代理 TUN 虚拟地址）
    try:
        out = subprocess.check_output(["ifconfig"], text=True, stderr=subprocess.DEVNULL)
        cands = []
        for line in out.splitlines():
            line = line.strip()
            if line.startswith("inet "):
                ip = line.split()[1]
                if ip.startswith("127.") or ip.startswith("198.18.") or ip.startswith("169.254."):
                    continue
                cands.append(ip)
        for prefix in ("192.168.", "10.", "172."):
            for ip in cands:
                if ip.startswith(prefix):
                    return ip
        if cands:
            return cands[0]
    except Exception:
        pass
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"
    finally:
        s.close()


def cleanup_rooms():
    now = time.time()
    stale = [k for k, v in ROOMS.items() if now - v["ts"] > ROOM_TTL]
    for k in stale:
        del ROOMS[k]


SERVER_INFO = {"lan_ip": "127.0.0.1", "http_port": 8080, "https_port": 8443,
               "phone_base_url": "", "host_url": ""}


def ensure_self_signed_cert(lan_ip):
    safe_ip = lan_ip.replace(".", "_")
    cert_path = os.path.join(tempfile.gettempdir(), f"xmas_cam_cert_{safe_ip}.pem")
    key_path = os.path.join(tempfile.gettempdir(), f"xmas_cam_key_{safe_ip}.pem")
    if os.path.exists(cert_path) and os.path.exists(key_path):
        return cert_path, key_path
    cmd = [
        "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
        "-keyout", key_path, "-out", cert_path, "-days", "30",
        "-subj", f"/CN={lan_ip}",
        "-addext", f"subjectAltName=IP:{lan_ip},IP:127.0.0.1,DNS:localhost",
    ]
    try:
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return cert_path, key_path
    except Exception:
        return None, None


class CamSignalHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def log_message(self, fmt, *args):
        # 静音高频 /api/signal 与 /api/frame 轮询日志，保留其他请求日志
        if args and ("/api/signal" in str(args[0]) or "/api/frame" in str(args[0])):
            return
        super().log_message(fmt, *args)

    def end_headers(self):
        # 防止手机端 Safari/Chrome 缓存旧版 JS/HTML
        if self.path.endswith((".js", ".html", ".css")) or "?" in self.path:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _send_json(self, obj, code=200):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/":
            self.path = "/christmas-tree-canvas.html"
            return super().do_GET()

        if parsed.path == "/api/info":
            return self._send_json(SERVER_INFO)

        if parsed.path == "/api/frame":
            qs = urllib.parse.parse_qs(parsed.query)
            room = (qs.get("room") or [""])[0]
            try:
                after = int((qs.get("after") or ["0"])[0])
            except ValueError:
                after = 0
            if not room:
                return self._send_json({"error": "invalid room"}, 400)
            with ROOMS_LOCK:
                fr = FRAMES.get(room)
                if not fr or fr["seq"] <= after:
                    self.send_response(204)
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    return
                data = fr["data"]
                seq = fr["seq"]
            self.send_response(200)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("X-Frame-Seq", str(seq))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)
            return

        if parsed.path == "/api/signal":
            qs = urllib.parse.parse_qs(parsed.query)
            room = (qs.get("room") or [""])[0]
            role = (qs.get("role") or [""])[0]
            try:
                since = int((qs.get("since") or ["0"])[0])
            except ValueError:
                since = 0
            if not room or role not in ("host", "phone"):
                return self._send_json({"error": "invalid params"}, 400)
            peer = "phone" if role == "host" else "host"
            with ROOMS_LOCK:
                cleanup_rooms()
                r = ROOMS.setdefault(room, {"host": [], "phone": [], "ts": time.time()})
                r["ts"] = time.time()
                queue = r[peer]
                msgs = queue[since:]
                nxt = len(queue)
            return self._send_json({"messages": msgs, "next": nxt})

        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/frame":
            qs = urllib.parse.parse_qs(parsed.query)
            room = (qs.get("room") or [""])[0]
            if not room:
                return self._send_json({"error": "invalid room"}, 400)
            length = int(self.headers.get("Content-Length") or "0")
            raw = self.rfile.read(min(length, 524288))
            with ROOMS_LOCK:
                prev = FRAMES.get(room)
                seq = (prev["seq"] + 1) if prev else 1
                FRAMES[room] = {"data": raw, "seq": seq, "ts": time.time()}
            return self._send_json({"ok": True, "seq": seq})

        if parsed.path != "/api/signal":
            return self._send_json({"error": "not found"}, 404)
        qs = urllib.parse.parse_qs(parsed.query)
        room = (qs.get("room") or [""])[0]
        role = (qs.get("role") or [""])[0]
        if not room or role not in ("host", "phone"):
            return self._send_json({"error": "invalid params"}, 400)
        length = int(self.headers.get("Content-Length") or "0")
        raw = self.rfile.read(min(length, 262144))
        try:
            msg = json.loads(raw.decode("utf-8"))
        except Exception:
            return self._send_json({"error": "invalid json"}, 400)
        with ROOMS_LOCK:
            cleanup_rooms()
            r = ROOMS.setdefault(room, {"host": [], "phone": [], "ts": time.time()})
            r["ts"] = time.time()
            r[role].append(msg)
        return self._send_json({"ok": True})


class ThreadedHTTPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    parser = argparse.ArgumentParser(description="北欧圣诞夜 · 局域网手机摄像头直连服务")
    parser.add_argument("--port", type=int, default=8443, help="手机端 HTTPS 监听端口（默认 8443）")
    parser.add_argument("--http-port", type=int, default=8080, help="电脑端本地 HTTP 端口（默认 8080，localhost 无安全警告）")
    parser.add_argument("--http", action="store_true", help="强制仅使用纯 HTTP")
    parser.add_argument("--open", action="store_true", help="启动后自动用默认浏览器打开电脑端页面")
    args = parser.parse_args()

    lan_ip = get_lan_ip()
    SERVER_INFO["lan_ip"] = lan_ip
    SERVER_INFO["http_port"] = args.http_port
    SERVER_INFO["https_port"] = args.port

    # 1. 电脑端 localhost HTTP 服务（Chrome 视为安全上下文，彻底告别“不安全”红字提示）
    local_httpd = ThreadedHTTPServer(("127.0.0.1", args.http_port), CamSignalHandler)
    threading.Thread(target=local_httpd.serve_forever, daemon=True).start()

    # 2. 手机端局域网 HTTPS 服务（共享同一套内存 WebRTC 信令房间）
    lan_httpd = ThreadedHTTPServer(("0.0.0.0", args.port), CamSignalHandler)
    scheme = "http"
    if not args.http:
        cert, key = ensure_self_signed_cert(lan_ip)
        if cert and key:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(certfile=cert, keyfile=key)
            lan_httpd.socket = ctx.wrap_socket(lan_httpd.socket, server_side=True)
            scheme = "https"
        else:
            print("[提示] 未找到 openssl，自动回退到 HTTP 模式。")

    phone_base = f"{scheme}://{lan_ip}:{args.port}/phone.html"
    SERVER_INFO["phone_base_url"] = phone_base

    SERVER_INFO["host_url"] = f"http://localhost:{args.http_port}/christmas-tree-canvas.html"
    host_url = SERVER_INFO["host_url"]
    print("\n✦ 北欧圣诞夜 · 双通道局域网手势服务已启动")
    print(f"  电脑浏览器打开（推荐，无安全警告）：{host_url}")
    print(f"  手机扫码通道（自动生成在二维码中）：{phone_base}")
    print("  按 Ctrl+C 停止服务。\n")
    if getattr(args, "open", False):
        try:
            import webbrowser
            webbrowser.open(host_url)
        except Exception:
            pass
    try:
        lan_httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止。")
    finally:
        local_httpd.shutdown()


if __name__ == "__main__":
    main()
