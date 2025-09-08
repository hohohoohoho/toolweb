from wsgi import app

if __name__ == "__main__":
    # 개발용(자동 리로드/디버그). 운영에서는 쓰지 마세요.
    app.run(host="127.0.0.1", port=5000, debug=True)
