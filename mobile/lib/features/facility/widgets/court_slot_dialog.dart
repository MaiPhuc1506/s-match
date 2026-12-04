import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';

import '../../../core/theme/app_colors.dart';
import '../services/facility_service.dart';

class CourtSlotDialog extends StatefulWidget {
  const CourtSlotDialog({
    super.key,
    required this.facilityId,
    required this.courtId,
    required this.date,
    required this.hours,
    required this.onSaved,
    this.slots = const [],
  });
  final List<Map> slots;
  final int facilityId, courtId;
  final DateTime date;
  final List<Map<String, dynamic>> hours;
  final Future<void> Function() onSaved;
  @override
  State<CourtSlotDialog> createState() => _CourtSlotDialogState();
}

class _CourtSlotDialogState extends State<CourtSlotDialog> {
  static const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  final start = TextEditingController();
  final end = TextEditingController();
  final price = TextEditingController();
  late final Set<int> selected;
  final Map<int, String> results = {};
  final Set<int> saved = {};
  bool saving = false;
  String? error;

  @override
  void initState() {
    super.initState();
    final day = widget.date.weekday % 7;
    selected = {day};
    final hours = widget.hours.where((h) => h['dayOfWeek'] == day);
    if (hours.length == 1) {
      start.text = hours.single['openTime'].toString().substring(0, 5);
      end.text = hours.single['closeTime'].toString().substring(0, 5);
    }
  }

  @override
  void dispose() {
    start.dispose();
    end.dispose();
    price.dispose();
    super.dispose();
  }

  int? minutes(String input) {
    if (!RegExp(r'^([01]\d|2[0-3]):[0-5]\d$').hasMatch(input)) return null;
    final parts = input.split(':').map(int.parse).toList();
    return parts[0] * 60 + parts[1];
  }

  String hoursFor(int day) {
    final ranges = widget.hours
        .where((h) => h['dayOfWeek'] == day)
        .map((h) => "${h['openTime']}–${h['closeTime']}")
        .join(', ');
    return ranges.isEmpty ? 'Hours not configured' : ranges;
  }

  Future<void> save() async {
    final from = minutes(start.text.trim()), to = minutes(end.text.trim());
    final hourly = double.tryParse(price.text.trim());
    if (selected.isEmpty ||
        from == null ||
        to == null ||
        to <= from ||
        hourly == null ||
        !hourly.isFinite ||
        hourly < 0) {
      setState(
        () => error = 'Select weekdays, valid HH:mm times and an hourly price.',
      );
      return;
    }
    final total = hourly * (to - from) / 60;
    if (!total.isFinite) {
      setState(() => error = 'Price is too large.');
      return;
    }
    setState(() {
      saving = true;
      error = null;
    });
    var changed = false;
    for (final day in selected.toList()) {
      final failure = await FacilityService.instance.addTimeSlotError(
        facilityId: widget.facilityId,
        courtId: widget.courtId,
        dayOfWeek: day,
        startTime: start.text.trim(),
        endTime: end.text.trim(),
        price: total,
      );
      if (!mounted) return;
      if (failure == null) {
        changed = true;
        saved.add(day);
        selected.remove(day);
        results[day] = 'Saved';
      } else {
        results[day] = failure;
      }
      setState(() {});
    }
    if (changed) await widget.onSaved();
    if (!mounted) return;
    setState(() => saving = false);
    if (selected.isEmpty) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final from = minutes(start.text.trim()), to = minutes(end.text.trim());
    final hourly = double.tryParse(price.text.trim());
    final duration = from != null && to != null ? to - from : 0;
    return PopScope(
      canPop: !saving,
      child: Theme(
        data: Theme.of(context).copyWith(
          textTheme: GoogleFonts.plusJakartaSansTextTheme(
            Theme.of(context).textTheme,
          ),
          colorScheme: Theme.of(context).colorScheme
              .copyWith(primary: AppColors.primary),
          inputDecorationTheme: InputDecorationTheme(
            isDense: true,
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 12,
              vertical: 12,
            ),
            labelStyle: GoogleFonts.plusJakartaSans(
              color: AppColors.textSecondary,
            ),
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10),
              borderSide: const BorderSide(color: AppColors.border),
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(10),
              borderSide: const BorderSide(color: AppColors.primary, width: 2),
            ),
          ),
        ),
        child: AlertDialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('Add Time Slot'),
              if (error != null)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      error!,
                      style: const TextStyle(color: Colors.red, fontSize: 13),
                    ),
                  ),
                ),
            ],
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Selected weekdays repeat weekly.'),
                Wrap(
                  spacing: 4,
                  children: [
                    for (final day in [1, 2, 3, 4, 5, 6, 0])
                      FilterChip(
                        visualDensity: VisualDensity.compact,
                        showCheckmark: false,
                        backgroundColor: AppColors.background,
                        selectedColor: const Color(0xFFDDF1E9),
                        side: BorderSide(
                          color: selected.contains(day)
                              ? AppColors.primary
                              : AppColors.border,
                        ),
                        labelStyle: GoogleFonts.plusJakartaSans(
                          color: selected.contains(day)
                              ? AppColors.primaryDark
                              : AppColors.textPrimary,
                          fontWeight: selected.contains(day)
                              ? FontWeight.w600
                              : FontWeight.w400,
                        ),
                        label: Text(
                          '${days[day]}${widget.slots.any((s) => s['dayOfWeek'] == day && s['isActive'] == true) ? ' •' : ''}',
                        ),
                        selected: selected.contains(day),
                        onSelected: saving || saved.contains(day)
                            ? null
                            : (on) {
                                HapticFeedback.selectionClick();
                                setState(() {
                                  on ? selected.add(day) : selected.remove(day);
                                });
                              },
                      ),
                  ],
                ),
                Wrap(
                  spacing: 8,
                  children: [
                    TextButton(
                      onPressed: saving
                          ? null
                          : () => setState(() {
                              selected.addAll(
                                List.generate(
                                  7,
                                  (i) => i,
                                ).where((i) => !saved.contains(i)),
                              );
                            }),
                      child: const Text('Select all'),
                    ),
                    TextButton(
                      onPressed: saving ? null : () => setState(selected.clear),
                      child: const Text('Clear selection'),
                    ),
                  ],
                ),
                const Text('• Existing schedule: new ranges must not overlap.'),
                for (final day in selected)
                  Text('${days[day]} · ${hoursFor(day)}'),
                const SizedBox(height: 8),
                TextField(
                  controller: start,
                  enabled: !saving,
                  onChanged: (_) => setState(() {}),
                  decoration: const InputDecoration(labelText: 'Start (HH:mm)'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: end,
                  enabled: !saving,
                  onChanged: (_) => setState(() {}),
                  decoration: const InputDecoration(labelText: 'End (HH:mm)'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: price,
                  enabled: !saving,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  onChanged: (_) => setState(() {}),
                  decoration: const InputDecoration(
                    labelText: 'Hourly price (VND/hour)',
                  ),
                ),
                if (duration > 0 &&
                    hourly != null &&
                    hourly.isFinite &&
                    hourly >= 0)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text(
                      '$duration minutes · ${formatFacilityMoney(hourly)}/hour\n'
                      '${formatFacilityMoney(hourly / 2)}/30 min\nTotal range: ${formatFacilityMoney(hourly * duration / 60)}',
                    ),
                  ),
                for (final entry in results.entries)
                  Text('${days[entry.key]}: ${entry.value}'),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: saving ? null : () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: saving ? null : save,
              style: FilledButton.styleFrom(backgroundColor: AppColors.primary),
              child: Text(saving ? 'Saving…' : 'Save'),
            ),
          ],
        ),
      ),
    );
  }
}
