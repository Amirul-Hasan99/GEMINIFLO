import 'package:flutter/widgets.dart';

class GoogleSignInWebButton extends StatelessWidget {
  const GoogleSignInWebButton({
    required this.enabled,
    required this.onIdToken,
    required this.onError,
    this.isSignUp = false,
    super.key,
  });

  final bool enabled;
  final ValueChanged<String> onIdToken;
  final ValueChanged<Object> onError;
  final bool isSignUp;

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}
