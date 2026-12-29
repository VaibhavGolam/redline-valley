import unreal as ue
assets = ue.EditorAssetLibrary

for p in assets.list_assets('/Game/RV/Meshes'):
    if any(name in p for name in ('SM_rock_', 'SM_boulder_', 'SM_mountainside_')):
        obj = assets.load_asset(p)
        settings = obj.get_editor_property('nanite_settings')
        settings.set_editor_property('enabled', True)
        obj.set_editor_property('nanite_settings', settings)
        if not assets.save_loaded_asset(obj, only_if_is_dirty=False):
            raise RuntimeError('Could not save '+p)
        ue.log('RV022 Nanite ' + p + ' ' + str(obj.get_editor_property('nanite_settings').get_editor_property('enabled')))
dst='/Game/RV/FX/NS_Impact'
if not assets.does_asset_exist(dst):
    src = ue.load_object(None, '/Niagara/DefaultAssets/Templates/Systems/DirectionalBurstLightweight.DirectionalBurstLightweight')
    system = ue.AssetToolsHelpers.get_asset_tools().duplicate_asset('NS_Impact','/Game/RV/FX',src)
    if not system:
        raise RuntimeError('Impact emitter missing')
    assets.save_loaded_asset(system)
ue.log('RV022 impact ' + str(assets.load_asset(dst)))
