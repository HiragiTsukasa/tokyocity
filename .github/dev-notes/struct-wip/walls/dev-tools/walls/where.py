# folders. STRUCT_SCRATCH: results of the preparation (st-viaducts, st-levels, sd-levels); WALLS_DIR: own folder with work/ and out/ (default: sd-walls in the first one).
# Without the variables the folders above this file are searched for st-levels.
import os
HERE=os.path.dirname(os.path.abspath(__file__)); ST=os.environ.get('STRUCT_SCRATCH')
if not ST:
    ST=HERE
    while ST!='/' and not os.path.isdir(ST+'/st-levels'): ST=os.path.dirname(ST)
WD=os.environ.get('WALLS_DIR') or ST+'/sd-walls'
