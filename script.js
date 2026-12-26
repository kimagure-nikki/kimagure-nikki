
// 日記データを保存する
let diaries = JSON.parse(localStorage.getItem("diaries")) || {};

// 現在表示している日付
let currentDate = new Date();
let selectedDate = "";
let editingPhoto = "";

// スライドショー用
let slideshowPhotos = [];
let slideshowIndex = 0;
let slideshowTimer = null;
let isPlaying = false;


// 画面を切り替える
function showPage(pageName) {

    const pages = document.querySelectorAll(".page");

    pages.forEach(page => {
        page.classList.add("hidden");
    });

    document.getElementById(pageName).classList.remove("hidden");
    // 検索画面では右上の検索マークを隠す
    const searchButton = document.getElementById("header-search-button");

    if (pageName === "search") {
        searchButton.style.display = "none";
    } else {
        searchButton.style.display = "block";
    }

    if (pageName === "calendar") {
        displayCalendar();
    }

    if (pageName === "diary") {
        displayDiary(selectedDate);
    }

    if (pageName === "home") {
        displayHomeCalendar();
    }

    if (pageName === "photos") {
        displayPhotos();
    }
}


// 日付を YYYY-MM-DD の形式にする
function formatDate(date) {

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// カレンダーを表示する
function displayCalendar() {

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    document.getElementById("month-title").textContent =
        `${year}年 ${month + 1}月`;

    const grid = document.getElementById("calendar-grid");

    grid.innerHTML = "";

    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];

    weekdays.forEach(day => {
        const div = document.createElement("div");
        div.textContent = day;
        grid.appendChild(div);
    });

    // 月の最初の曜日
    const firstDay = new Date(year, month, 1).getDay();

    // 月の日数
    const lastDate = new Date(year, month + 1, 0).getDate();

    // 最初の空白
    for (let i = 0; i < firstDay; i++) {
        grid.appendChild(document.createElement("div"));
    }

    // 日付を表示
    for (let day = 1; day <= lastDate; day++) {

        const date = new Date(year, month, day);
        const dateString = formatDate(date);

        const button = document.createElement("button");

        button.textContent = day;

        // 日記がある日には色をつける
        if (diaries[dateString]) {
            button.classList.add("has-diary");
        }

        // 選択中の日付
        if (dateString === selectedDate) {
            button.classList.add("selected");
        }

        // 日付を押したとき
        button.onclick = function() {
            selectedDate = dateString;
            showPage("diary");
        };

        grid.appendChild(button);
    }
}


// 前月・翌月に移動する
function changeMonth(amount) {

    currentDate.setMonth(currentDate.getMonth() + amount);

    displayCalendar();
}


// ホーム画面の小さなカレンダー
function displayHomeCalendar() {

    const calendar = document.getElementById("home-calendar");

    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    calendar.innerHTML =
        `<p>${year}年 ${month + 1}月</p>`;

    const days = new Date(year, month + 1, 0).getDate();

    for (let day = 1; day <= days; day++) {

        const date = formatDate(new Date(year, month, day));

        if (diaries[date]) {
            calendar.innerHTML +=
                `<span style="color:#b58b61;">● </span>`;
        }
    }
}


// 日記の入力画面を開く
function openNewDiary(date = formatDate(new Date())) {

    selectedDate = date;

    // 指定した日付の情報を読み込む
    loadDiaryIntoEditor(date);

    showPage("editor");
}


// 指定した日付の日記を入力欄に反映する
function loadDiaryIntoEditor(date) {

    const diary = diaries[date];

    // 日付を設定
    document.getElementById("diary-input-date").value = date;

    // その日の日記を表示
    document.getElementById("diary-input-text").value =
        diary ? diary.text : "";

    // その日の写真を表示
    editingPhoto = diary ? diary.photo : "";

    document.getElementById("preview-image").src =
        editingPhoto || "";

    // 前に選択した写真ファイルをリセット
    document.getElementById("photo-input").value = "";
}


// 入力画面で日付を変更したとき
document.getElementById("diary-input-date")
    .addEventListener("change", function() {

        const newDate = this.value;

        if (!newDate) return;

        selectedDate = newDate;

        // 新しい日付の情報を読み込む
        loadDiaryIntoEditor(newDate);
    });


    // 写真を選択したとき
    document.getElementById("photo-input").addEventListener(
        "change", function(event) {

            const file = event.target.files[0];

            if (!file) return;

            const reader = new FileReader();

            reader.onload = function() {

                const image = new Image();

                image.onload = function() {

                    const canvas = document.createElement("canvas");

                    // 写真の最大サイズ
                    const maxSize = 1200;

                    let width = image.width;
                    let height = image.height;

                    // 大きすぎる写真を縮小
                    if (width > maxSize || height > maxSize) {

                        const ratio = Math.min(
                            maxSize / width,
                            maxSize / height
                        );

                        width *= ratio;
                        height *= ratio;
                    }

                    canvas.width = width;
                    canvas.height = height;

                    const ctx = canvas.getContext("2d");

                    ctx.drawImage(image, 0, 0, width, height);

                    // JPEG形式で圧縮
                    editingPhoto = canvas.toDataURL("image/jpeg", 0.7);

                    document.getElementById("preview-image").src =
                        editingPhoto;
                };

                image.src = reader.result;
            };

            reader.readAsDataURL(file);
        }
    );


    // 日記を保存する
    function saveDiary() {

        const date =
            document.getElementById("diary-input-date").value;

        const text =
            document.getElementById("diary-input-text").value;

        if (!date) {
            alert("日付を選択してください。");
            return;
        }

        if (!text.trim() && !editingPhoto) {
            alert("日記か写真を入力してください。");
            return;
        }

        // 元のデータを残しておく
        const previousDiaries = JSON.stringify(diaries);

        diaries[date] = {
            text: text,
            photo: editingPhoto
        };

        try {

            // ブラウザに保存
            localStorage.setItem("diaries", JSON.stringify(diaries));

            selectedDate = date;

            alert("日記を保存しました！");

            showPage("diary");

        } catch (error) {

            // 保存に失敗したら元に戻す
            diaries = JSON.parse(previousDiaries);

            alert("保存できませんでした。写真のサイズを小さくして、もう一度試してください。");
        }
    }


// 日記を表示する
function displayDiary(date) {

    // 日付が未選択なら最新の日記を表示
    if (!date) {
        const dates = Object.keys(diaries).sort();
        date = dates[dates.length - 1] || "";
        selectedDate = date;
    }

    const diary = diaries[date];

    const dateTitle = document.getElementById("diary-date");
    const text = document.getElementById("display-text");
    const photo = document.getElementById("display-photo");
    const message = document.getElementById("photo-message");

    // 日記がない場合
    if (!diary) {

        // 選択した日付を表示
        if (date) {
            const parts = date.split("-");
            dateTitle.textContent =
              `${parts[0]}年 ${Number(parts[1])}月 ${Number(parts[2])}日の日記`;
        } else {
            dateTitle.textContent = "日記を選択してください";
        }

        text.textContent = "この日の日記はまだありません。";

        photo.style.display = "none";
        message.style.display = "block";

        document.getElementById("edit-button").style.display = "none";

        // 日記を書くボタンを表示
        document.getElementById("create-diary-button").style.display = "block";

        return;
    }

    // 日記がある場合は日記を書くボタンを隠す
    document.getElementById("create-diary-button").style.display = "none";

    // 日付を表示する
    const parts = date.split("-");
    dateTitle.textContent =
        `${parts[0]}年 ${Number(parts[1])}月 ${Number(parts[2])}日の日記`;

    // 日記の文章を表示
    text.textContent = diary.text;

    // 写真を表示
    if (diary.photo) {

        photo.src = diary.photo;
        photo.style.display = "block";
        message.style.display = "none";

    } else {

        photo.style.display = "none";
        message.style.display = "block";
    }

    document.getElementById("edit-button").style.display = "inline-block";
}


// 日記を編集する
function editDiary() {

    if (selectedDate) {
        openNewDiary(selectedDate);
    }
}


// 前の日・次の日に移動する
function changeDiaryDate(amount) {

    // 現在の日付を取得
    let date;

    if (selectedDate) {
        date = new Date(selectedDate + "T00:00:00");
    } else {
        date = new Date();
    }

    // 日付を1日進める・戻す
    date.setDate(date.getDate() + amount);

    // 新しい日付を保存
    selectedDate = formatDate(date);

    // 新しい日付の日記を表示
    displayDiary(selectedDate);
}


// キーワード検索
function searchDiary() {

    const keyword =
        document.getElementById("search-input").value.trim();

    const results =
        document.getElementById("search-results");

    results.innerHTML = "";

    if (!keyword) {
        results.textContent = "検索する言葉を入力してください。";
        return;
    }

    let count = 0;

    for (const date in diaries) {

        const diary = diaries[date];

        if (diary.text.includes(keyword)) {

            const result = document.createElement("div");

            result.className = "search-result";

            const title = document.createElement("h3");
            title.textContent = date;

            const content = document.createElement("p");
            content.textContent = diary.text;

            result.appendChild(title);
            result.appendChild(content);

            result.onclick = function() {

                selectedDate = date;
                showPage("diary");
            };

            results.appendChild(result);

            count++;
        }
    }

    if (count === 0) {
        results.textContent = "該当する日記はありません。";
    }
}
// 写真一覧を表示する
function displayPhotos() {

    const container = document.getElementById("photo-gallery");

    container.innerHTML = "";

    // 写真がある日付だけを取り出して、新しい順に並べる
    const dates = Object.keys(diaries)
        .filter(date => diaries[date].photo)
        .sort((a, b) => b.localeCompare(a));

    // 写真がない場合
    if (dates.length === 0) {
        container.textContent = "まだ写真はありません。";
        return;
    }

    // 写真を1枚ずつ表示する
    dates.forEach(date => {

        const item = document.createElement("div");
        item.className = "photo-memory";

        const img = document.createElement("img");
        img.src = diaries[date].photo;
        img.alt = date + "の写真";

        // 写真をクリックすると拡大表示
        img.onclick = function() {
            openPhotoModal(diaries[date].photo);
        };

        const dateText = document.createElement("p");

        const parts = date.split("-");

        dateText.textContent =
            `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;

        item.appendChild(img);
        item.appendChild(dateText);

        container.appendChild(item);
    });
}

// スライドショーを開始する
function startSlideshow() {

    // 写真がある日付だけを取り出す
    slideshowPhotos = Object.keys(diaries)
        .filter(date => diaries[date].photo)
        .sort((a, b) => b.localeCompare(a));

    if (slideshowPhotos.length === 0) {
        alert("まだ写真がありません。");
        return;
    }

    // 最初の写真から開始
    slideshowIndex = 0;

    // スライドショーを表示
    document.getElementById("slideshow").classList.remove("hidden");

    showSlideshowPhoto();

    // 自動再生
    isPlaying = true;
    updatePlayButton();

    slideshowTimer = setInterval(nextPhoto, 3000);
}


// 写真を表示する
function showSlideshowPhoto() {

    const date = slideshowPhotos[slideshowIndex];

    document.getElementById("slideshow-image").src =
        diaries[date].photo;

    const parts = date.split("-");

    document.getElementById("slideshow-date").textContent =
        `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;

}


// 次の写真へ
function nextPhoto() {

    slideshowIndex++;

    if (slideshowIndex >= slideshowPhotos.length) {
        slideshowIndex = 0;
    }

    showSlideshowPhoto();
}


// 前の写真へ
function previousPhoto() {

    slideshowIndex--;

    if (slideshowIndex < 0) {
        slideshowIndex = slideshowPhotos.length - 1;
    }

    showSlideshowPhoto();
}


// 再生・一時停止を切り替える
function toggleSlideshow() {

    if (isPlaying) {

        clearInterval(slideshowTimer);
        isPlaying = false;

    } else {

        slideshowTimer = setInterval(nextPhoto, 3000);
        isPlaying = true;

    }

    updatePlayButton();
}


// ボタンの文字を変更する
function updatePlayButton() {

    document.getElementById("slideshow-play-button").textContent =
        isPlaying ? "一時停止" : "再生";

}


// スライドショーを閉じる
function closeSlideshow() {

    clearInterval(slideshowTimer);

    slideshowTimer = null;
    isPlaying = false;

    document.getElementById("slideshow").classList.add("hidden");

}

// 最初にホーム画面を表示
displayHomeCalendar();

// 写真をクリックしたときに拡大表示
function openPhotoModal(photoSrc) {
    const modal = document.getElementById("photo-modal");
    const modalImage = document.getElementById("modal-photo");

    modalImage.src = photoSrc;
    modal.classList.remove("hidden");
}

// 拡大表示を閉じる
function closePhotoModal() {
    const modal = document.getElementById("photo-modal");

    modal.classList.add("hidden");
}

// 検索欄でEnterキーを押したとき
document.getElementById("search-input").addEventListener("keydown", function(event) {

    if (event.key === "Enter") {
        searchDiary();
    }

});
