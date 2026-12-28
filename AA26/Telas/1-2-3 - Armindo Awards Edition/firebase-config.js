// ============================================================
//  CONFIGURAÇÃO FIREBASE (Realtime Database)
//  1. console.firebase.google.com → criar projeto
//  2. Build → Realtime Database → Criar base de dados
//     Regras (para jogar em casa/teste):
//        { "rules": { "rooms": { ".read": true, ".write": true } } }
//  3. Definições do projeto → "As suas apps" → Web (</>) → copiar o firebaseConfig
//     (tem de incluir databaseURL) e substituir abaixo.
//
//  Enquanto isto não estiver preenchido, o jogo corre em MODO LOCAL
//  (só funciona entre separadores do mesmo browser — serve para testar).
// ============================================================
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDtdvcsGJaHUW7X7hIGWXjp4paat82STKA",
  authDomain: "armindo-news.firebaseapp.com",
  databaseURL: "https://armindo-news-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "armindo-news",
  storageBucket: "armindo-news.firebasestorage.app",
  messagingSenderId: "907903605545",
  appId: "1:907903605545:web:8d71781fb9a364efee7538"
};
