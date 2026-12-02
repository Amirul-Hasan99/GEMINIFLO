import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/app_scaffold_messenger.dart';

class FirebasePushService {
  FirebasePushService._();

  static StreamSubscription<String>? _tokenSubscription;
  static StreamSubscription<RemoteMessage>? _messageSubscription;
  static ApiClient? _client;

  static Future<void> register(ApiClient client) async {
    if (kIsWeb) return;
    _client = client;
    try {
      if (Firebase.apps.isEmpty) await Firebase.initializeApp();
      final messaging = FirebaseMessaging.instance;
      final permission = await messaging.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );
      if (permission.authorizationStatus == AuthorizationStatus.denied) return;
      final token = await messaging.getToken();
      if (token != null) await _saveToken(token);
      _tokenSubscription ??= messaging.onTokenRefresh.listen((value) {
        unawaited(_saveToken(value));
      });
      _messageSubscription ??= FirebaseMessaging.onMessage.listen((message) {
        final title = message.notification?.title;
        final body = message.notification?.body;
        if (title == null || body == null) return;
        appScaffoldMessengerKey.currentState?.showSnackBar(
          SnackBar(
            content: Text('$title\n$body'),
            backgroundColor: AppColors.primary,
            behavior: SnackBarBehavior.floating,
          ),
        );
      });
    } catch (_) {
      // Push is optional; booking and the in-app notification list still work.
    }
  }

  static Future<void> unregister(ApiClient client) async {
    if (kIsWeb) return;
    try {
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null) {
        await client.delete(
          ApiConstants.fcmDeviceToken,
          data: {'token': token},
        );
      }
    } catch (_) {
      // A failed unregister must not prevent sign-out.
    }
    _client = null;
  }

  static Future<void> _saveToken(String token) async {
    final client = _client;
    if (client == null) return;
    try {
      await client.post(
        ApiConstants.fcmDeviceToken,
        data: {'token': token, 'platform': defaultTargetPlatform.name},
      );
    } catch (_) {}
  }
}
