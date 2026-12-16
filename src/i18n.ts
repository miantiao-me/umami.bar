import { signal } from "@preact/signals";

export type Locale = "en" | "zh-Hans" | "zh-Hant" | "ja" | "ko";

const STRINGS: Record<Exclude<Locale, "en">, Record<string, string>> = {
  "zh-Hans": {
    "Some websites are unavailable": "部分网站未返回数据",
    "View details": "查看详情",
    "Above {threshold} across 1 visible website.": "1 个可见网站超过 {threshold}。",
    "Above {threshold} across {n} visible websites.": "{n} 个可见网站合计超过 {threshold}。",
    "Add a website in Umami, and it shows up here.": "在 Umami 中添加网站后会显示在这里。",
    "Bounce rate": "跳出率",
    "Choose the websites to show in Settings.": "请在设置中选择要显示的网站。",
    "Connect to Umami": "连接 Umami",
    "Could not connect to sign in.": "无法连接以登录。",
    "Could not reach the server.": "无法连接服务器。",
    "Couldn't load statistics. Open the dashboard to retry.": "无法加载统计数据，请打开看板重试。",
    "Couldn't load team websites. {error}": "无法加载团队网站。{error}",
    "Couldn't load your websites": "无法加载你的网站",
    "Couldn't sign in to Umami. Check the endpoint and account details.":
      "无法登录 Umami，请检查端点和账户信息。",
    Countries: "国家/地区",
    Direct: "直接访问",
    "Drag websites to put them in your order": "拖动网站以按你的顺序排列",
    "Drag websites to put them in your order, here or in the list.":
      "在这里或列表中拖动网站，即可按你的顺序排列。",
    "Enter a non-negative whole number.": "请输入非负整数。",
    "Every website is hidden": "所有网站都已隐藏",
    "Invalid API endpoint URL.": "API 端点 URL 无效。",
    "Invalid Umami response.": "Umami 响应无效。",
    "Invalid live count": "实时人数无效",
    "Invalid sign-in response.": "登录响应无效。",
    "Live visitor alerts": "实时访客提醒",
    "Loading Umami…": "正在加载 Umami…",
    "Loading websites…": "正在加载网站…",
    "Most Visitors First": "访客最多的在前",
    "Most visitors first": "访客最多的在前",
    "No websites to show. Open the dashboard to choose websites.":
      "没有可显示的网站，请打开看板选择网站。",
    "No websites yet": "还没有网站",
    "Nothing found at this endpoint.": "此端点下没有找到内容。",
    "Nothing in this range": "此时间范围内没有数据",
    Notifications: "通知",
    "Notify once when the live total for visible websites exceeds the threshold. After it falls back to the threshold or below, notify again on the next rise.":
      "可见网站的实时总人数超过阈值时通知一次；回落到阈值或以下后，下次超过时再次通知。",
    "Notify when live visitors exceed the threshold": "实时访客超过阈值时通知",
    "Auto-expand Notch on spike": "流量激增时自动展开刘海",
    "Count + 24h sparkline": "人数 + 24h 趋势",
    "Count only": "仅人数",
    "Menu Bar": "菜单栏",
    "Menu bar style": "菜单栏样式",
    "Notch spike alert": "刘海流量激增提醒",
    "Open Settings": "打开设置",
    "Open Umami": "打开 Umami",
    "Open Umami to configure your websites.": "打开 Umami 看板以配置网站。",
    "Open in Umami": "在 Umami 中打开",
    "Show a Notch activity pill when live visitors exceed the threshold":
      "实时访客超过阈值时在刘海显示活动提示",
    "Top page": "热门页面",
    "Traffic spike": "流量激增",
    Order: "排序",
    Pages: "页面",
    Range: "时间范围",
    Referrers: "引荐来源",
    Refresh: "刷新",
    Save: "保存",
    "Set the API endpoint and either an API key or your self-hosted username and password in this dashboard's inputs.":
      "请在此看板的输入项中设置 API 端点，以及 API 密钥或自托管实例的用户名和密码。",
    Settings: "设置",
    "Show {name}": "显示 {name}",
    "The API key was rejected.": "API 密钥被拒绝。",
    "The request timed out.": "请求超时。",
    "The server answered {status}.": "服务器返回 {status}。",
    "The username or password was rejected.": "用户名或密码被拒绝。",
    "Too many requests. Try again in a minute.": "请求过多，请一分钟后重试。",
    "Try again": "重试",
    "Umami Cloud requires an API key.": "Umami Cloud 需要 API 密钥。",
    Unknown: "未知",
    Views: "浏览量",
    "Views per visit": "每次访问浏览量",
    "Visit duration": "访问时长",
    "Visitor threshold": "访客阈值",
    Visitors: "访客",
    "Visitors and views by day": "按天统计的访客和浏览量",
    "Visitors and views by hour": "按小时统计的访客和浏览量",
    "Visitors · sum": "访客 · 合计",
    "Visitors · {range}": "访客 · {range}",
    Visits: "访问",
    Websites: "网站",
    "Your Order": "你的顺序",
    "Your Umami session was rejected. Check the account permissions.":
      "Umami 会话被拒绝，请检查账户权限。",
    "Your order": "你的顺序",
    "by visitors": "按访客数",
    "down {p}": "下降 {p}",
    "in your order": "按你的顺序",
    new: "新增",
    "previous 24 hours": "过去 24 小时",
    "previous 30 days": "过去 30 天",
    "previous 7 days": "过去 7 天",
    "previous 90 days": "过去 90 天",
    "up {p}": "上升 {p}",
    "{n} online": "{n} 人在线",
    "{n} visitor in the last 5 minutes": "过去 5 分钟内 {n} 位访客",
    "{n} visitor online": "{n} 位访客在线",
    "{n} visitors in the last 5 minutes": "过去 5 分钟内 {n} 位访客",
    "{n} visitors online": "{n} 位访客在线",
    "{n} websites": "{n} 个网站",
  },
  "zh-Hant": {
    "Some websites are unavailable": "部分網站未傳回資料",
    "View details": "查看詳情",
    "Above {threshold} across 1 visible website.": "1 個可見網站超過 {threshold}。",
    "Above {threshold} across {n} visible websites.": "{n} 個可見網站合計超過 {threshold}。",
    "Add a website in Umami, and it shows up here.": "在 Umami 中新增網站後會顯示在這裡。",
    "Bounce rate": "跳出率",
    "Choose the websites to show in Settings.": "請在設定中選擇要顯示的網站。",
    "Connect to Umami": "連接 Umami",
    "Could not connect to sign in.": "無法連線以登入。",
    "Could not reach the server.": "無法連線至伺服器。",
    "Couldn't load statistics. Open the dashboard to retry.": "無法載入統計資料，請開啟看板重試。",
    "Couldn't load team websites. {error}": "無法載入團隊網站。{error}",
    "Couldn't load your websites": "無法載入你的網站",
    "Couldn't sign in to Umami. Check the endpoint and account details.":
      "無法登入 Umami，請檢查端點和帳號資訊。",
    Countries: "國家/地區",
    Direct: "直接造訪",
    "Drag websites to put them in your order": "拖曳網站以按你的順序排列",
    "Drag websites to put them in your order, here or in the list.":
      "在這裡或列表中拖曳網站，即可按你的順序排列。",
    "Enter a non-negative whole number.": "請輸入非負整數。",
    "Every website is hidden": "所有網站都已隱藏",
    "Invalid API endpoint URL.": "API 端點 URL 無效。",
    "Invalid Umami response.": "Umami 回應無效。",
    "Invalid live count": "即時人數無效",
    "Invalid sign-in response.": "登入回應無效。",
    "Live visitor alerts": "即時訪客提醒",
    "Loading Umami…": "正在載入 Umami…",
    "Loading websites…": "正在載入網站…",
    "Most Visitors First": "訪客最多的在前",
    "Most visitors first": "訪客最多的在前",
    "No websites to show. Open the dashboard to choose websites.":
      "沒有可顯示的網站，請開啟看板選擇網站。",
    "No websites yet": "還沒有網站",
    "Nothing found at this endpoint.": "此端點下找不到內容。",
    "Nothing in this range": "此時間範圍內沒有資料",
    Notifications: "通知",
    "Notify once when the live total for visible websites exceeds the threshold. After it falls back to the threshold or below, notify again on the next rise.":
      "可見網站的即時總人數超過門檻時通知一次；回落到門檻或以下後，下次超過時再次通知。",
    "Notify when live visitors exceed the threshold": "即時訪客超過門檻時通知",
    "Auto-expand Notch on spike": "流量激增時自動展開瀏海",
    "Count + 24h sparkline": "人數 + 24h 趨勢",
    "Count only": "僅人數",
    "Menu Bar": "選單列",
    "Menu bar style": "選單列樣式",
    "Notch spike alert": "瀏海流量激增提醒",
    "Open Settings": "開啟設定",
    "Open Umami": "開啟 Umami",
    "Open Umami to configure your websites.": "開啟 Umami 看板以設定網站。",
    "Open in Umami": "在 Umami 中開啟",
    "Show a Notch activity pill when live visitors exceed the threshold":
      "即時訪客超過門檻時在瀏海顯示活動提示",
    "Top page": "熱門頁面",
    "Traffic spike": "流量激增",
    Order: "排序",
    Pages: "頁面",
    Range: "時間範圍",
    Referrers: "參照來源",
    Refresh: "重新整理",
    Save: "儲存",
    "Set the API endpoint and either an API key or your self-hosted username and password in this dashboard's inputs.":
      "請在此看板的輸入項中設定 API 端點，以及 API 金鑰或自架實例的使用者名稱和密碼。",
    Settings: "設定",
    "Show {name}": "顯示 {name}",
    "The API key was rejected.": "API 金鑰遭拒。",
    "The request timed out.": "請求逾時。",
    "The server answered {status}.": "伺服器回傳 {status}。",
    "The username or password was rejected.": "使用者名稱或密碼遭拒。",
    "Too many requests. Try again in a minute.": "請求過多，請一分鐘後再試。",
    "Try again": "重試",
    "Umami Cloud requires an API key.": "Umami Cloud 需要 API 金鑰。",
    Unknown: "未知",
    Views: "瀏覽量",
    "Views per visit": "每次造訪瀏覽量",
    "Visit duration": "造訪時間",
    "Visitor threshold": "訪客門檻",
    Visitors: "訪客",
    "Visitors and views by day": "按天統計的訪客與瀏覽量",
    "Visitors and views by hour": "按小時統計的訪客與瀏覽量",
    "Visitors · sum": "訪客 · 合計",
    "Visitors · {range}": "訪客 · {range}",
    Visits: "造訪",
    Websites: "網站",
    "Your Order": "你的順序",
    "Your Umami session was rejected. Check the account permissions.":
      "Umami 工作階段遭拒，請檢查帳號權限。",
    "Your order": "你的順序",
    "by visitors": "按訪客數",
    "down {p}": "下降 {p}",
    "in your order": "按你的順序",
    new: "新增",
    "previous 24 hours": "過去 24 小時",
    "previous 30 days": "過去 30 天",
    "previous 7 days": "過去 7 天",
    "previous 90 days": "過去 90 天",
    "up {p}": "上升 {p}",
    "{n} online": "{n} 人在線",
    "{n} visitor in the last 5 minutes": "過去 5 分鐘內 {n} 位訪客",
    "{n} visitor online": "{n} 位訪客在線",
    "{n} visitors in the last 5 minutes": "過去 5 分鐘內 {n} 位訪客",
    "{n} visitors online": "{n} 位訪客在線",
    "{n} websites": "{n} 個網站",
  },
  ja: {
    "Some websites are unavailable": "一部のサイトのデータがありません",
    "View details": "詳細を表示",
    "Above {threshold} across 1 visible website.":
      "表示中の 1 件のウェブサイトが {threshold} を超えました。",
    "Above {threshold} across {n} visible websites.":
      "表示中の {n} 件のウェブサイトの合計が {threshold} を超えました。",
    "Add a website in Umami, and it shows up here.":
      "Umami でウェブサイトを追加すると、ここに表示されます。",
    "Bounce rate": "直帰率",
    "Choose the websites to show in Settings.": "設定で表示するウェブサイトを選んでください。",
    "Connect to Umami": "Umami に接続",
    "Could not connect to sign in.": "サインインのために接続できません。",
    "Could not reach the server.": "サーバーに接続できません。",
    "Couldn't load statistics. Open the dashboard to retry.":
      "統計を読み込めません。ダッシュボードを開いて再試行してください。",
    "Couldn't load team websites. {error}": "チームのウェブサイトを読み込めません。{error}",
    "Couldn't load your websites": "ウェブサイトを読み込めません",
    "Couldn't sign in to Umami. Check the endpoint and account details.":
      "Umami にサインインできません。エンドポイントとアカウント情報を確認してください。",
    Countries: "国/地域",
    Direct: "直接",
    "Drag websites to put them in your order": "ウェブサイトをドラッグして並べ替え",
    "Drag websites to put them in your order, here or in the list.":
      "ここまたはリストでウェブサイトをドラッグして並べ替えます。",
    "Enter a non-negative whole number.": "0 以上の整数を入力してください。",
    "Every website is hidden": "すべてのウェブサイトが非表示です",
    "Invalid API endpoint URL.": "API エンドポイント URL が無効です。",
    "Invalid Umami response.": "Umami の応答が無効です。",
    "Invalid live count": "リアルタイムの人数が無効です",
    "Invalid sign-in response.": "サインインの応答が無効です。",
    "Live visitor alerts": "リアルタイム訪問者の通知",
    "Loading Umami…": "Umami を読み込み中…",
    "Loading websites…": "ウェブサイトを読み込み中…",
    "Most Visitors First": "訪問者の多い順",
    "Most visitors first": "訪問者の多い順",
    "No websites to show. Open the dashboard to choose websites.":
      "表示するウェブサイトがありません。ダッシュボードを開いて選んでください。",
    "No websites yet": "ウェブサイトはまだありません",
    "Nothing found at this endpoint.": "このエンドポイントには何も見つかりません。",
    "Nothing in this range": "この期間にはデータがありません",
    Notifications: "通知",
    "Notify once when the live total for visible websites exceeds the threshold. After it falls back to the threshold or below, notify again on the next rise.":
      "表示中のウェブサイトのリアルタイム合計がしきい値を超えたら一度通知します。しきい値以下に戻った後、再び超えたときにもう一度通知します。",
    "Notify when live visitors exceed the threshold": "リアルタイム訪問者がしきい値を超えたら通知",
    "Auto-expand Notch on spike": "急増時にノッチを自動展開",
    "Count + 24h sparkline": "人数 + 24時間推移",
    "Count only": "人数のみ",
    "Menu Bar": "メニューバー",
    "Menu bar style": "メニューバースタイル",
    "Notch spike alert": "ノッチ急増アラート",
    "Open Settings": "設定を開く",
    "Open Umami": "Umami を開く",
    "Open Umami to configure your websites.": "Umami を開いてウェブサイトを設定してください。",
    "Open in Umami": "Umami で開く",
    "Show a Notch activity pill when live visitors exceed the threshold":
      "リアルタイム訪問者がしきい値を超えたらノッチにアクティビティを表示",
    "Top page": "人気ページ",
    "Traffic spike": "トラフィック急増",
    Order: "並び順",
    Pages: "ページ",
    Range: "期間",
    Referrers: "参照元",
    Refresh: "更新",
    Save: "保存",
    "Set the API endpoint and either an API key or your self-hosted username and password in this dashboard's inputs.":
      "このダッシュボードの入力項目に API エンドポイントと、API キーまたはセルフホストのユーザー名とパスワードを設定してください。",
    Settings: "設定",
    "Show {name}": "{name} を表示",
    "The API key was rejected.": "API キーが拒否されました。",
    "The request timed out.": "リクエストがタイムアウトしました。",
    "The server answered {status}.": "サーバーが {status} を返しました。",
    "The username or password was rejected.": "ユーザー名またはパスワードが拒否されました。",
    "Too many requests. Try again in a minute.":
      "リクエストが多すぎます。1 分後に再試行してください。",
    "Try again": "再試行",
    "Umami Cloud requires an API key.": "Umami Cloud には API キーが必要です。",
    Unknown: "不明",
    Views: "表示回数",
    "Views per visit": "訪問あたりの表示回数",
    "Visit duration": "滞在時間",
    "Visitor threshold": "訪問者のしきい値",
    Visitors: "訪問者",
    "Visitors and views by day": "日別の訪問者と表示回数",
    "Visitors and views by hour": "時間別の訪問者と表示回数",
    "Visitors · sum": "訪問者 · 合計",
    "Visitors · {range}": "訪問者 · {range}",
    Visits: "訪問",
    Websites: "ウェブサイト",
    "Your Order": "自分の順序",
    "Your Umami session was rejected. Check the account permissions.":
      "Umami のセッションが拒否されました。アカウントの権限を確認してください。",
    "Your order": "自分の順序",
    "by visitors": "訪問者順",
    "down {p}": "{p} 減少",
    "in your order": "自分の順序",
    new: "新規",
    "previous 24 hours": "過去 24 時間",
    "previous 30 days": "過去 30 日間",
    "previous 7 days": "過去 7 日間",
    "previous 90 days": "過去 90 日間",
    "up {p}": "{p} 増加",
    "{n} online": "{n} 人がオンライン",
    "{n} visitor in the last 5 minutes": "過去 5 分間に {n} 人の訪問者",
    "{n} visitor online": "{n} 人の訪問者がオンライン",
    "{n} visitors in the last 5 minutes": "過去 5 分間に {n} 人の訪問者",
    "{n} visitors online": "{n} 人の訪問者がオンライン",
    "{n} websites": "{n} 件のウェブサイト",
  },
  ko: {
    "Some websites are unavailable": "일부 사이트의 데이터가 없습니다",
    "View details": "상세 보기",
    "Above {threshold} across 1 visible website.":
      "표시된 웹사이트 1개가 {threshold}을(를) 넘었습니다.",
    "Above {threshold} across {n} visible websites.":
      "표시된 웹사이트 {n}개의 합계가 {threshold}을(를) 넘었습니다.",
    "Add a website in Umami, and it shows up here.":
      "Umami에서 웹사이트를 추가하면 여기에 표시됩니다.",
    "Bounce rate": "이탈률",
    "Choose the websites to show in Settings.": "설정에서 표시할 웹사이트를 선택하세요.",
    "Connect to Umami": "Umami 연결",
    "Could not connect to sign in.": "로그인을 위해 연결할 수 없습니다.",
    "Could not reach the server.": "서버에 연결할 수 없습니다.",
    "Couldn't load statistics. Open the dashboard to retry.":
      "통계를 불러올 수 없습니다. 대시보드를 열어 다시 시도하세요.",
    "Couldn't load team websites. {error}": "팀 웹사이트를 불러올 수 없습니다. {error}",
    "Couldn't load your websites": "웹사이트를 불러올 수 없습니다",
    "Couldn't sign in to Umami. Check the endpoint and account details.":
      "Umami에 로그인할 수 없습니다. 엔드포인트와 계정 정보를 확인하세요.",
    Countries: "국가/지역",
    Direct: "직접",
    "Drag websites to put them in your order": "웹사이트를 끌어 순서를 정하세요",
    "Drag websites to put them in your order, here or in the list.":
      "여기나 목록에서 웹사이트를 끌어 순서를 정하세요.",
    "Enter a non-negative whole number.": "0 이상의 정수를 입력하세요.",
    "Every website is hidden": "모든 웹사이트가 숨겨져 있습니다",
    "Invalid API endpoint URL.": "API 엔드포인트 URL이 올바르지 않습니다.",
    "Invalid Umami response.": "Umami 응답이 올바르지 않습니다.",
    "Invalid live count": "실시간 인원이 올바르지 않습니다",
    "Invalid sign-in response.": "로그인 응답이 올바르지 않습니다.",
    "Live visitor alerts": "실시간 방문자 알림",
    "Loading Umami…": "Umami를 불러오는 중…",
    "Loading websites…": "웹사이트를 불러오는 중…",
    "Most Visitors First": "방문자 많은 순",
    "Most visitors first": "방문자 많은 순",
    "No websites to show. Open the dashboard to choose websites.":
      "표시할 웹사이트가 없습니다. 대시보드를 열어 웹사이트를 선택하세요.",
    "No websites yet": "아직 웹사이트가 없습니다",
    "Nothing found at this endpoint.": "이 엔드포인트에서 아무것도 찾을 수 없습니다.",
    "Nothing in this range": "이 기간에는 데이터가 없습니다",
    Notifications: "알림",
    "Notify once when the live total for visible websites exceeds the threshold. After it falls back to the threshold or below, notify again on the next rise.":
      "표시된 웹사이트의 실시간 합계가 기준을 넘으면 한 번 알립니다. 기준 이하로 내려간 뒤 다시 넘으면 다시 알립니다.",
    "Notify when live visitors exceed the threshold": "실시간 방문자가 기준을 넘으면 알림",
    "Auto-expand Notch on spike": "급증 시 노치 자동 확장",
    "Count + 24h sparkline": "인원 + 24시간 추세",
    "Count only": "인원만",
    "Menu Bar": "메뉴 막대",
    "Menu bar style": "메뉴 막대 스타일",
    "Notch spike alert": "노치 트래픽 급증 알림",
    "Open Settings": "설정 열기",
    "Open Umami": "Umami 열기",
    "Open Umami to configure your websites.": "Umami를 열어 웹사이트를 설정하세요.",
    "Open in Umami": "Umami에서 열기",
    "Show a Notch activity pill when live visitors exceed the threshold":
      "실시간 방문자가 기준을 넘으면 노치에 활동 표시",
    "Top page": "인기 페이지",
    "Traffic spike": "트래픽 급증",
    Order: "순서",
    Pages: "페이지",
    Range: "기간",
    Referrers: "리퍼러",
    Refresh: "새로 고침",
    Save: "저장",
    "Set the API endpoint and either an API key or your self-hosted username and password in this dashboard's inputs.":
      "이 대시보드의 입력 항목에 API 엔드포인트와 API 키 또는 자체 호스팅 사용자 이름과 비밀번호를 설정하세요.",
    Settings: "설정",
    "Show {name}": "{name} 표시",
    "The API key was rejected.": "API 키가 거부되었습니다.",
    "The request timed out.": "요청 시간이 초과되었습니다.",
    "The server answered {status}.": "서버가 {status}을(를) 반환했습니다.",
    "The username or password was rejected.": "사용자 이름 또는 비밀번호가 거부되었습니다.",
    "Too many requests. Try again in a minute.": "요청이 너무 많습니다. 1분 후 다시 시도하세요.",
    "Try again": "다시 시도",
    "Umami Cloud requires an API key.": "Umami Cloud에는 API 키가 필요합니다.",
    Unknown: "알 수 없음",
    Views: "조회수",
    "Views per visit": "방문당 조회수",
    "Visit duration": "방문 시간",
    "Visitor threshold": "방문자 기준",
    Visitors: "방문자",
    "Visitors and views by day": "일별 방문자 및 조회수",
    "Visitors and views by hour": "시간별 방문자 및 조회수",
    "Visitors · sum": "방문자 · 합계",
    "Visitors · {range}": "방문자 · {range}",
    Visits: "방문",
    Websites: "웹사이트",
    "Your Order": "내 순서",
    "Your Umami session was rejected. Check the account permissions.":
      "Umami 세션이 거부되었습니다. 계정 권한을 확인하세요.",
    "Your order": "내 순서",
    "by visitors": "방문자순",
    "down {p}": "{p} 감소",
    "in your order": "내 순서",
    new: "신규",
    "previous 24 hours": "지난 24시간",
    "previous 30 days": "지난 30일",
    "previous 7 days": "지난 7일",
    "previous 90 days": "지난 90일",
    "up {p}": "{p} 증가",
    "{n} online": "{n}명 온라인",
    "{n} visitor in the last 5 minutes": "최근 5분 동안 방문자 {n}명",
    "{n} visitor online": "방문자 {n}명 온라인",
    "{n} visitors in the last 5 minutes": "최근 5분 동안 방문자 {n}명",
    "{n} visitors online": "방문자 {n}명 온라인",
    "{n} websites": "웹사이트 {n}개",
  },
};

export function matchLocale(tag: string): Locale | null {
  const lower = tag.trim().toLowerCase().replaceAll("_", "-");
  if (/^zh-hans(?:-|$)/.test(lower)) return "zh-Hans";
  if (/^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(lower)) return "zh-Hant";
  if (/^zh(?:-|$)/.test(lower)) return "zh-Hans";
  if (/^ja(?:-|$)/.test(lower)) return "ja";
  if (/^ko(?:-|$)/.test(lower)) return "ko";
  if (/^en(?:-|$)/.test(lower)) return "en";
  return null;
}

function detectLanguage(): Locale {
  if (typeof navigator === "undefined") return "en";
  const tags = Array.isArray(navigator.languages)
    ? navigator.languages
    : typeof navigator.language === "string"
      ? [navigator.language]
      : [];
  for (const tag of tags) {
    const matched = matchLocale(String(tag));
    if (matched) return matched;
  }
  return "en";
}

export const currentLocale = signal<Locale>(detectLanguage());

export async function initLocale(): Promise<void> {
  if (typeof $metrix === "undefined") return;
  try {
    if (!(await $metrix.caniuse?.("app.locale"))) return;
    const raw = await $metrix.system?.("app.locale");
    if (!raw || typeof raw !== "string") return;
    const next = matchLocale(raw) ?? "en";
    if (next !== currentLocale.value) {
      currentLocale.value = next;
      $metrix.invalidate();
    }
  } catch {
    // Keep fallback locale when host locale queries fail.
  }
}

export function tr(source: string): string {
  const lang = currentLocale.value;
  if (lang === "en") return source;
  return STRINGS[lang][source] ?? source;
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    values[key] === undefined ? "" : String(values[key]),
  );
}
