import 'package:dio/dio.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../../../../core/config/firebase_client_config.dart';

class GoogleAuthService {
  GoogleAuthService._();

  static final GoogleAuthService instance = GoogleAuthService._();
  static final GoogleSignIn _googleSignIn = GoogleSignIn.instance;
  static Future<void>? _initialization;

  String get _emailApiKey {
    final value = FirebaseClientConfig.webApiKey;
    if (!RegExp(r'^AIza[A-Za-z0-9_-]{35}$').hasMatch(value)) {
      throw StateError(
        'Firebase API key web tidak valid. Build ulang dengan npm run web:build agar key dibaca dari google-services.json.',
      );
    }
    return value;
  }

  Future<void> initializeGoogleSignIn() async {
    _initialization ??= _googleSignIn.initialize(
      clientId: kIsWeb ? FirebaseClientConfig.googleWebClientId : null,
    );
    await _initialization;
  }

  Future<String> signInAndGetFirebaseToken() async {
    if (kIsWeb) {
      throw UnsupportedError(
        'Gunakan tombol Google resmi pada halaman untuk login di web.',
      );
    }
    await _initializeNativeFirebase();
    await initializeGoogleSignIn();
    final account = await _googleSignIn.authenticate();
    return signInNativeAccount(account);
  }

  Future<String> signInNativeAccount(GoogleSignInAccount account) async {
    final credential = GoogleAuthProvider.credential(
      idToken: account.authentication.idToken,
    );
    final userCredential = await FirebaseAuth.instance.signInWithCredential(
      credential,
    );
    final token = await userCredential.user?.getIdToken(true);
    if (token == null || token.isEmpty) {
      throw StateError('Firebase tidak memberikan token autentikasi.');
    }
    return token;
  }

  Future<String> exchangeWebGoogleToken(String googleIdToken) async {
    final apiKey = _emailApiKey;

    try {
      final response = await Dio().post<Map<String, dynamic>>(
        'https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp',
        queryParameters: {'key': apiKey},
        data: {
          'postBody':
              'id_token=${Uri.encodeQueryComponent(googleIdToken)}&providerId=google.com',
          'requestUri': Uri.base.origin,
          'returnIdpCredential': true,
          'returnSecureToken': true,
        },
      );
      final firebaseToken = response.data?['idToken']?.toString();
      if (firebaseToken == null || firebaseToken.isEmpty) {
        throw StateError('Firebase tidak memberikan token autentikasi.');
      }
      return firebaseToken;
    } on DioException catch (error) {
      final details = error.response?.data;
      final firebaseError = details is Map
          ? (details['error'] is Map
                ? (details['error'] as Map)['message']?.toString()
                : null)
          : null;
      if (firebaseError?.contains('OPERATION_NOT_ALLOWED') ?? false) {
        throw StateError(
          'Provider Google belum diaktifkan pada Firebase Authentication.',
        );
      }
      throw StateError(
        firebaseError == null
            ? 'Google belum dapat dihubungkan ke Firebase. Periksa provider Google dan domain yang diizinkan.'
            : 'Google gagal masuk ke Firebase ($firebaseError). Periksa provider dan konfigurasi domain.',
      );
    }
  }

  Future<({bool accountCreated, bool emailVerified})> beginEmailVerification({
    required String email,
    required String password,
  }) async {
    if (kIsWeb) {
      var createdForThisAttempt = false;
      Map<String, dynamic> auth;
      try {
        auth = await _emailAuthRequest('accounts:signUp', {
          'email': email,
          'password': password,
          'returnSecureToken': true,
        });
        createdForThisAttempt = true;
      } on StateError catch (error) {
        if (!error.toString().contains('EMAIL_EXISTS')) rethrow;
        auth = await _emailAuthRequest('accounts:signInWithPassword', {
          'email': email,
          'password': password,
          'returnSecureToken': true,
        });
      }
      final idToken = auth['idToken']?.toString();
      if (idToken == null || idToken.isEmpty) {
        throw StateError('Firebase tidak memberikan token autentikasi.');
      }
      final account = await _emailAuthRequest('accounts:lookup', {
        'idToken': idToken,
      });
      final users = account['users'];
      final verified =
          users is List &&
          users.isNotEmpty &&
          users.first is Map &&
          users.first['emailVerified'] == true;
      final providers = users is List && users.isNotEmpty && users.first is Map
          ? users.first['providerUserInfo']
          : null;
      final emailOnlyAccount =
          providers is List &&
          providers.isNotEmpty &&
          providers.every(
            (provider) =>
                provider is Map && provider['providerId'] == 'password',
          );
      if (!verified) {
        await _emailAuthRequest('accounts:sendOobCode', {
          'requestType': 'VERIFY_EMAIL',
          'idToken': idToken,
        });
      }
      return (
        accountCreated:
            createdForThisAttempt || (!verified && emailOnlyAccount),
        emailVerified: verified,
      );
    }

    await _initializeNativeFirebase();
    UserCredential credential;
    var createdForThisAttempt = false;
    try {
      credential = await FirebaseAuth.instance.createUserWithEmailAndPassword(
        email: email,
        password: password,
      );
      createdForThisAttempt = true;
    } on FirebaseAuthException catch (error) {
      if (error.code != 'email-already-in-use') rethrow;
      try {
        credential = await FirebaseAuth.instance.signInWithEmailAndPassword(
          email: email,
          password: password,
        );
      } on FirebaseAuthException {
        throw StateError(
          'Email sudah digunakan. Gunakan kata sandi yang terdaftar atau masuk dengan Google.',
        );
      }
    }
    final user = credential.user;
    if (user == null) throw StateError('Akun Firebase tidak ditemukan.');
    await user.reload();
    var currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser?.emailVerified != true) {
      await currentUser!.sendEmailVerification();
    }
    final emailOnlyAccount =
        currentUser?.providerData.isEmpty == true ||
        (currentUser?.providerData.every(
              (provider) => provider.providerId == 'password',
            ) ??
            false);
    return (
      accountCreated:
          createdForThisAttempt ||
          (currentUser?.emailVerified != true && emailOnlyAccount),
      emailVerified: currentUser?.emailVerified == true,
    );
  }

  Future<void> resendEmailVerification({
    required String email,
    required String password,
  }) async {
    if (kIsWeb) {
      final auth = await _emailAuthRequest('accounts:signInWithPassword', {
        'email': email,
        'password': password,
        'returnSecureToken': true,
      });
      final idToken = auth['idToken']?.toString();
      if (idToken == null || idToken.isEmpty) {
        throw StateError('Firebase tidak memberikan token autentikasi.');
      }
      final account = await _emailAuthRequest('accounts:lookup', {
        'idToken': idToken,
      });
      final users = account['users'];
      final verified =
          users is List &&
          users.isNotEmpty &&
          users.first is Map &&
          users.first['emailVerified'] == true;
      if (verified) {
        throw StateError(
          'Email Anda sudah terverifikasi. Tekan tombol lanjut.',
        );
      }
      await _emailAuthRequest('accounts:sendOobCode', {
        'requestType': 'VERIFY_EMAIL',
        'idToken': idToken,
      });
      return;
    }

    await _initializeNativeFirebase();
    final credential = await FirebaseAuth.instance.signInWithEmailAndPassword(
      email: email,
      password: password,
    );
    final user = credential.user;
    if (user == null) throw StateError('Akun Firebase tidak ditemukan.');
    await user.reload();
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser?.emailVerified == true) {
      throw StateError('Email Anda sudah terverifikasi. Tekan tombol lanjut.');
    }
    await currentUser!.sendEmailVerification();
  }

  Future<String> verifiedEmailIdToken({
    required String email,
    required String password,
  }) async {
    if (kIsWeb) {
      final auth = await _emailAuthRequest('accounts:signInWithPassword', {
        'email': email,
        'password': password,
        'returnSecureToken': true,
      });
      final idToken = auth['idToken']?.toString();
      if (idToken == null || idToken.isEmpty) {
        throw StateError('Firebase tidak memberikan token autentikasi.');
      }
      final account = await _emailAuthRequest('accounts:lookup', {
        'idToken': idToken,
      });
      final users = account['users'];
      final user = users is List && users.isNotEmpty && users.first is Map
          ? users.first as Map
          : null;
      if (user?['emailVerified'] != true) {
        throw StateError(
          'Email belum terverifikasi. Buka tautan di email Anda.',
        );
      }
      if (user?['email']?.toString().toLowerCase() != email.toLowerCase()) {
        throw StateError(
          'Email Firebase tidak cocok dengan email pendaftaran.',
        );
      }
      return idToken;
    }

    await _initializeNativeFirebase();
    var user = FirebaseAuth.instance.currentUser;
    if (user?.email?.toLowerCase() != email.toLowerCase()) {
      final credential = await FirebaseAuth.instance.signInWithEmailAndPassword(
        email: email,
        password: password,
      );
      user = credential.user;
    }
    if (user == null) {
      throw StateError('Silakan masuk ulang ke akun pendaftaran.');
    }
    await user.reload();
    user = FirebaseAuth.instance.currentUser;
    if (user?.emailVerified != true) {
      throw StateError('Email belum terverifikasi. Buka tautan di email Anda.');
    }
    final idToken = await user!.getIdToken(true);
    if (idToken == null || idToken.isEmpty) {
      throw StateError('Firebase tidak memberikan token autentikasi.');
    }
    return idToken;
  }

  Future<void> discardTemporaryEmailAccount(String idToken) async {
    try {
      if (kIsWeb) {
        await _emailAuthRequest('accounts:delete', {'idToken': idToken});
      } else {
        await FirebaseAuth.instance.currentUser?.delete();
      }
    } catch (_) {
      // The Geminiflo account and session have already been created successfully.
    }
  }

  Future<Map<String, dynamic>> _emailAuthRequest(
    String action,
    Map<String, dynamic> body,
  ) async {
    try {
      final response = await Dio().post<Map<String, dynamic>>(
        'https://identitytoolkit.googleapis.com/v1/$action',
        queryParameters: {'key': _emailApiKey},
        data: body,
      );
      return response.data ?? const {};
    } on DioException catch (error) {
      final payload = error.response?.data;
      final code = payload is Map && payload['error'] is Map
          ? (payload['error'] as Map)['message']?.toString()
          : null;
      if (code?.contains('OPERATION_NOT_ALLOWED') ?? false) {
        throw StateError(
          'Metode email/password belum diaktifkan di Firebase Authentication.',
        );
      }
      if (code?.contains('EMAIL_EXISTS') ?? false) {
        throw StateError('EMAIL_EXISTS');
      }
      if ((code?.contains('INVALID_LOGIN_CREDENTIALS') ?? false) ||
          (code?.contains('INVALID_PASSWORD') ?? false) ||
          (code?.contains('EMAIL_NOT_FOUND') ?? false)) {
        throw StateError(
          'Email sudah digunakan. Periksa kata sandi atau masuk dengan Google.',
        );
      }
      if (code?.contains('WEAK_PASSWORD') ?? false) {
        throw StateError('Kata sandi harus terdiri dari minimal 6 karakter.');
      }
      if (code?.contains('INVALID_EMAIL') ?? false) {
        throw StateError('Format email tidak valid.');
      }
      throw StateError(
        code == null
            ? 'Layanan verifikasi Firebase tidak dapat dihubungi.'
            : 'Verifikasi email gagal ($code).',
      );
    }
  }

  Future<void> signOut() async {
    if (!kIsWeb && Firebase.apps.isNotEmpty) {
      await FirebaseAuth.instance.signOut();
    }
    await _googleSignIn.signOut();
  }

  Future<void> _initializeNativeFirebase() async {
    try {
      if (Firebase.apps.isEmpty) await Firebase.initializeApp();
    } on FirebaseException catch (error) {
      throw StateError(
        'Firebase Android belum dikonfigurasi (${error.code}). Tambahkan google-services.json dan aktifkan Google Sign-In di Firebase Console.',
      );
    }
  }
}
