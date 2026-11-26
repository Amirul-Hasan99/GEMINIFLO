/// Firebase configuration parameters mapped from service_account credentials.
class FirebaseConfig {
  static const String projectId = 'geminiflo';
  static const String privateKeyId = '9ee232588bfd0356de7cb8c0647a123942594d86';
  static const String clientEmail = 'firebase-adminsdk-fbsvc@geminiflo.iam.gserviceaccount.com';
  static const String clientId = '117062737630810396129';
  static const String authUri = 'https://accounts.google.com/o/oauth2/auth';
  static const String tokenUri = 'https://oauth2.googleapis.com/token';
  static const String universeDomain = 'googleapis.com';

  /// Path to the local service account json if needed by server scripts or storage.
  static const String serviceAccountPath = 'firebase_service_account.json';
}
