# 3D 保安模型
- 人體底模、體型、骨架權重：MakeHuman 官方素材（CC0 1.0，可商用、免標示）。https://github.com/makehumancommunity/makehuman
- 制服、帽子、鞋子、徽章、頭髮：`build.py` 自行產生的原創造型。
- `pack.py` 輸出 `guard.json`，再分成 `shared/sec-guard-m.js`（男）與 `shared/sec-guard-f.js`（女），網頁只載入需要的那一個。
