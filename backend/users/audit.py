from django.forms.models import model_to_dict

from .models import AuditLog


def snapshot(instance, fields=None):
    data = model_to_dict(instance, fields=fields)
    return {k: (str(v) if v is not None else None) for k, v in data.items()}


def record(actor, action, instance, before=None, after=None):
    changes = {}
    if action == 'update' and before is not None and after is not None:
        changes = {k: [before.get(k), v] for k, v in after.items() if before.get(k) != v}
    elif action == 'create' and after is not None:
        changes = after
    elif action == 'delete' and before is not None:
        changes = before
    AuditLog.objects.create(
        actor=actor if actor and actor.is_authenticated else None,
        action=action,
        object_type=instance._meta.label,
        object_id=str(instance.pk),
        object_repr=str(instance)[:200],
        changes=changes,
    )


class AuditedModelMixin:
    """For DRF generic views / viewsets: log create, update and delete."""

    def perform_create(self, serializer):
        instance = serializer.save()
        record(self.request.user, 'create', instance, after=snapshot(instance))

    def perform_update(self, serializer):
        before = snapshot(serializer.instance)
        instance = serializer.save()
        record(self.request.user, 'update', instance, before=before, after=snapshot(instance))

    def perform_destroy(self, instance):
        before = snapshot(instance)
        record(self.request.user, 'delete', instance, before=before)
        instance.delete()
