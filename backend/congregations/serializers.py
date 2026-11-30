from rest_framework import serializers

from .models import District, LocalChurch, Station


class StationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Station
        fields = ['id', 'name', 'created_at']


class DistrictSerializer(serializers.ModelSerializer):
    station_name = serializers.CharField(source='station.name', read_only=True)

    class Meta:
        model = District
        fields = ['id', 'name', 'station', 'station_name', 'created_at']


class LocalChurchSerializer(serializers.ModelSerializer):
    district_name = serializers.CharField(source='district.name', read_only=True)
    station_id = serializers.IntegerField(source='district.station_id', read_only=True)
    station_name = serializers.CharField(source='district.station.name', read_only=True)

    class Meta:
        model = LocalChurch
        fields = ['id', 'name', 'district', 'district_name', 'station_id', 'station_name', 'is_active', 'created_at']
