# study
一个自己用的学习网站的空壳。内容不在这里，要输密码才能打开。

- 改完网站先跑`node tools/release.mjs`，它会检查有没有不该公开的东西，并生成版本号和离线清单，通过后再推送。
- `node tools/key.mjs`：在电脑上设置密码。
- `js/github.js`是唯一知道内容放在哪里的文件。
