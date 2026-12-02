import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../../../../core/constants/api_constants.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/theme/app_colors.dart';

class BookingAvailabilityCalendar extends StatefulWidget {
  const BookingAvailabilityCalendar({
    super.key,
    required this.productId,
    required this.apiClient,
    this.initialDate,
    this.excludeBookingId,
  });

  final String productId;
  final ApiClient apiClient;
  final DateTime? initialDate;
  final String? excludeBookingId;

  @override
  State<BookingAvailabilityCalendar> createState() =>
      _BookingAvailabilityCalendarState();
}

class _BookingAvailabilityCalendarState
    extends State<BookingAvailabilityCalendar> {
  late DateTime _month;
  Set<String> _unavailable = {};
  bool _loading = true;
  String? _error;
  int _requestId = 0;

  DateTime get _today => DateUtils.dateOnly(DateTime.now());
  DateTime get _lastDate =>
      DateUtils.dateOnly(DateTime.now().add(const Duration(days: 365)));

  @override
  void initState() {
    super.initState();
    final date = widget.initialDate ?? _today.add(const Duration(days: 1));
    _month = DateTime(date.year, date.month);
    _loadMonth();
  }

  String _key(DateTime date) =>
      '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';

  Future<void> _loadMonth() async {
    final requestId = ++_requestId;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final response = await widget.apiClient.get(
        ApiConstants.productAvailabilityCalendar(widget.productId),
        queryParameters: {
          'month': _key(DateTime(_month.year, _month.month, 1)).substring(0, 7),
          if (widget.excludeBookingId != null)
            'exclude_booking_id': widget.excludeBookingId,
        },
      );
      final data = response.data['data'];
      final dates = data is Map ? data['unavailable_dates'] : null;
      if (dates is! List)
        throw const FormatException('Data kalender tidak valid.');
      if (!mounted || requestId != _requestId) return;
      setState(() {
        _unavailable = dates.map((value) => value.toString()).toSet();
        _loading = false;
      });
    } catch (_) {
      if (!mounted || requestId != _requestId) return;
      setState(() {
        _loading = false;
        _error = 'Tanggal belum dapat dimuat. Periksa koneksi lalu coba lagi.';
      });
    }
  }

  void _changeMonth(int offset) {
    final next = DateTime(_month.year, _month.month + offset);
    if (next.isBefore(DateTime(_today.year, _today.month)) ||
        next.isAfter(DateTime(_lastDate.year, _lastDate.month))) {
      return;
    }
    setState(() => _month = next);
    _loadMonth();
  }

  @override
  Widget build(BuildContext context) {
    final firstWeekday =
        (DateTime(_month.year, _month.month, 1).weekday + 6) % 7;
    final daysInMonth = DateTime(_month.year, _month.month + 1, 0).day;
    final cells = <Widget>[];
    for (var i = 0; i < firstWeekday; i++) {
      cells.add(const SizedBox.shrink());
    }
    for (var day = 1; day <= daysInMonth; day++) {
      final date = DateTime(_month.year, _month.month, day);
      final dateKey = _key(date);
      final unavailable = _unavailable.contains(dateKey);
      final selected =
          widget.initialDate != null &&
          DateUtils.isSameDay(date, widget.initialDate);
      final enabled =
          !_loading &&
          _error == null &&
          !unavailable &&
          !date.isBefore(_today) &&
          !date.isAfter(_lastDate);
      cells.add(
        Semantics(
          button: enabled,
          enabled: enabled,
          label: unavailable ? '$day, sudah dipesan' : '$day',
          child: InkWell(
            onTap: enabled ? () => Navigator.of(context).pop(date) : null,
            borderRadius: BorderRadius.circular(24),
            child: Container(
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: selected ? AppColors.primary : null,
                border: unavailable
                    ? Border.all(
                        color: AppColors.statusError.withValues(alpha: .45),
                      )
                    : null,
              ),
              child: Text(
                '$day',
                style: TextStyle(
                  color: selected
                      ? Colors.white
                      : unavailable ||
                            date.isBefore(_today) ||
                            date.isAfter(_lastDate)
                      ? AppColors.textMuted
                      : AppColors.textPrimary,
                  decoration: unavailable ? TextDecoration.lineThrough : null,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                ),
              ),
            ),
          ),
        ),
      );
    }

    return Dialog(
      backgroundColor: AppColors.background,
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(22)),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                const Expanded(
                  child: Text(
                    'Pilih tanggal acara',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                  ),
                ),
                IconButton(
                  tooltip: 'Tutup',
                  onPressed: () => Navigator.of(context).pop(),
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            Row(
              children: [
                IconButton(
                  tooltip: 'Bulan sebelumnya',
                  onPressed: _loading ? null : () => _changeMonth(-1),
                  icon: const Icon(Icons.chevron_left),
                ),
                Expanded(
                  child: Text(
                    DateFormat('MMMM y', 'id_ID').format(_month),
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ),
                IconButton(
                  tooltip: 'Bulan berikutnya',
                  onPressed: _loading ? null : () => _changeMonth(1),
                  icon: const Icon(Icons.chevron_right),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Row(
              children: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
                  .map(
                    (label) => Expanded(
                      child: Center(
                        child: Text(
                          label,
                          style: const TextStyle(
                            color: AppColors.textMuted,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                  )
                  .toList(),
            ),
            const SizedBox(height: 6),
            if (_loading)
              const SizedBox(
                height: 250,
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              SizedBox(
                height: 250,
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(_error!, textAlign: TextAlign.center),
                      const SizedBox(height: 12),
                      TextButton.icon(
                        onPressed: _loadMonth,
                        icon: const Icon(Icons.refresh),
                        label: const Text('Coba lagi'),
                      ),
                    ],
                  ),
                ),
              )
            else
              GridView.count(
                crossAxisCount: 7,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                children: cells,
              ),
            const SizedBox(height: 10),
            Row(
              children: [
                Container(
                  width: 15,
                  height: 15,
                  decoration: BoxDecoration(
                    border: Border.all(
                      color: AppColors.statusError.withValues(alpha: .55),
                    ),
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 8),
                const Text('Sudah dipesan', style: TextStyle(fontSize: 12)),
                const Spacer(),
                const Text('Tanggal tersedia', style: TextStyle(fontSize: 12)),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
